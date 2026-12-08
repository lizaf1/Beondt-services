import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { supabase } from './db.js';
import { isSupabaseNetworkError, localStore } from './localStore.js';

const app = express();
app.set('trust proxy', 1);
const SECRET_KEY = process.env.JWT_SECRET || 'beondt-secret-key-change-this';

app.use(express.json());
app.use(cookieParser());

const getAuthCookieOptions = (req: express.Request, maxAge?: number) => {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    ...(maxAge !== undefined ? { maxAge } : {}),
  } as any;
};

const parseItems = (items: unknown): string[] => {
  if (Array.isArray(items)) return items.map((v) => String(v));
  if (typeof items === 'string' && items.trim()) {
    try {
      const parsed = JSON.parse(items);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
      if (typeof parsed === 'string') return parsed.split(',').map((s) => s.trim()).filter(Boolean);
    } catch {
      return items.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
};

const serializeItems = (items: unknown): string => {
  return JSON.stringify(parseItems(items));
};

// Multer setup for memory storage
const upload = multer({ storage: multer.memoryStorage() });

// Upload endpoint
app.post('/api/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  try {
    const file = req.file;
    const fileExt = file.originalname.split('.').pop();
    const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
    const filePath = `public/${fileName}`;

    const { error } = await supabase.storage
      .from('images') // Ensure you have a bucket named 'images' in Supabase
      .upload(filePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false
      });

    if (error) {
      console.error('Supabase upload error:', error);
      return res.status(isSupabaseNetworkError(error) ? 503 : 500).json({ error: error.message });
    }

    const { data: publicUrlData } = supabase.storage
      .from('images')
      .getPublicUrl(filePath);

    res.json({ url: publicUrlData.publicUrl });
  } catch (error: any) {
    console.error('Upload error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// Auth
app.post('/api/auth/login', async (req, res) => {
  let body = req.body;
  if (!body) body = {};
  else if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  } else if (Buffer.isBuffer(body)) {
    try { body = JSON.parse(body.toString()); } catch (e) { body = {}; }
  }
  
  const username = body.username;
  const password = body.password;
  
  const ADMIN_USER = process.env.ADMIN_USER || 'admin';
  const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'Beondt2024!';
  
  let user = null;
  let isMatch = false;

  if (username === ADMIN_USER && password === ADMIN_PASS) {
    user = { id: 0, username: ADMIN_USER, role: 'admin' };
    isMatch = true;
  }

  if (!user && typeof username === 'string' && typeof password === 'string') {
    try {
      const { data: dbUser, error } = await supabase
        .from('users')
        .select('*')
        .eq('username', username)
        .single();
        
      if (dbUser && !error) {
        isMatch = bcrypt.compareSync(password, dbUser.password);
        if (isMatch) user = dbUser;
      } else if (isSupabaseNetworkError(error)) {
        const localUser = localStore.findUser(username);
        if (localUser) {
          isMatch = bcrypt.compareSync(password, localUser.password);
          if (isMatch) user = localUser;
        }
      }
    } catch (dbError) {
      console.error('Database lookup failed during auth:', dbError);
      const localUser = localStore.findUser(username);
      if (localUser) {
        isMatch = bcrypt.compareSync(password, localUser.password);
        if (isMatch) user = localUser;
      }
    }
  }
  
  if (!user || !isMatch) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign({ id: user.id, username: user.username }, SECRET_KEY, { expiresIn: '24h' });
  
  res.cookie('token', token, getAuthCookieOptions(req, 24 * 60 * 60 * 1000));
  
  res.json({ success: true, user: { username: user.username } });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('token', getAuthCookieOptions(req));
  res.json({ success: true });
});

app.get('/api/auth/me', (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  
  try {
    const decoded = jwt.verify(token, SECRET_KEY);
    res.json({ user: decoded });
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

const requireAuth = (req: any, res: any, next: any) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
    if (origin && expectedHost) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== expectedHost) {
          return res.status(403).json({ error: 'Invalid request origin' });
        }
      } catch {
        return res.status(403).json({ error: 'Invalid request origin' });
      }
    }
  }

  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    jwt.verify(token, SECRET_KEY);
    next();
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// Industries
app.get('/api/industries', async (req, res) => {
  try {
    const { data, error } = await supabase.from('industries').select('*').order('id', { ascending: true });
    if (error) {
      if (isSupabaseNetworkError(error)) {
        return res.json(localStore.getIndustries().map((i) => ({ ...i, items: parseItems(i.items) })));
      }
      return res.status(500).json({ error: error.message });
    }
    res.json((data || []).map((i: any) => ({ ...i, items: parseItems(i.items) })));
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      return res.json(localStore.getIndustries().map((i) => ({ ...i, items: parseItems(i.items) })));
    }
    res.status(500).json({ error: err?.message || 'Failed to fetch industries' });
  }
});

app.post('/api/industries', requireAuth, async (req, res) => {
  const { title = '', description = '', icon = 'Settings', items = [], image = '' } = req.body || {};
  const serializedItems = serializeItems(items);
  try {
    const { data, error } = await supabase
      .from('industries')
      .insert([{ title, description, icon, items: serializedItems, image }])
      .select();
    if (error) {
      if (isSupabaseNetworkError(error)) {
        const created = localStore.createIndustry({ title, description, icon, items: serializedItems, image });
        return res.json({ id: created.id });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ id: data[0].id });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      const created = localStore.createIndustry({ title, description, icon, items: serializedItems, image });
      return res.json({ id: created.id });
    }
    res.status(500).json({ error: err?.message || 'Failed to create industry' });
  }
});

app.put('/api/industries/:id', requireAuth, async (req, res) => {
  const { title, description, icon, items, image } = req.body || {};
  const serializedItems = serializeItems(items);
  try {
    const { error } = await supabase
      .from('industries')
      .update({ title, description, icon, items: serializedItems, image })
      .eq('id', req.params.id);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        localStore.updateIndustry(Number(req.params.id), { title, description, icon, items: serializedItems, image });
        return res.json({ success: true });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      localStore.updateIndustry(Number(req.params.id), { title, description, icon, items: serializedItems, image });
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to update industry' });
  }
});

app.delete('/api/industries/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase.from('industries').delete().eq('id', req.params.id);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        localStore.deleteIndustry(Number(req.params.id));
        return res.json({ success: true });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      localStore.deleteIndustry(Number(req.params.id));
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to delete industry' });
  }
});

// Services
app.get('/api/services', async (req, res) => {
  try {
    const { data, error } = await supabase.from('services').select('*').order('id', { ascending: true });
    if (error) {
      if (isSupabaseNetworkError(error)) {
        return res.json(localStore.getServices());
      }
      return res.status(500).json({ error: error.message });
    }
    res.json(data || []);
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      return res.json(localStore.getServices());
    }
    res.status(500).json({ error: err?.message || 'Failed to fetch services' });
  }
});

app.post('/api/services', requireAuth, async (req, res) => {
  const { title = '', description = '', icon = 'Settings' } = req.body || {};
  try {
    const { data, error } = await supabase.from('services').insert([{ title, description, icon }]).select();
    if (error) {
      if (isSupabaseNetworkError(error)) {
        const created = localStore.createService({ title, description, icon });
        return res.json({ id: created.id });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ id: data[0].id });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      const created = localStore.createService({ title, description, icon });
      return res.json({ id: created.id });
    }
    res.status(500).json({ error: err?.message || 'Failed to create service' });
  }
});

app.put('/api/services/:id', requireAuth, async (req, res) => {
  const { title, description, icon } = req.body || {};
  try {
    const { error } = await supabase.from('services').update({ title, description, icon }).eq('id', req.params.id);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        localStore.updateService(Number(req.params.id), { title, description, icon });
        return res.json({ success: true });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      localStore.updateService(Number(req.params.id), { title, description, icon });
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to update service' });
  }
});

app.delete('/api/services/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase.from('services').delete().eq('id', req.params.id);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        localStore.deleteService(Number(req.params.id));
        return res.json({ success: true });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      localStore.deleteService(Number(req.params.id));
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to delete service' });
  }
});

// Blog Posts
app.get('/api/blog', async (req, res) => {
  try {
    const { data, error } = await supabase.from('blog_posts').select('*').order('id', { ascending: false });
    if (error) {
      if (isSupabaseNetworkError(error)) {
        return res.json(localStore.getBlogPosts());
      }
      return res.status(500).json({ error: error.message });
    }
    res.json(data || []);
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      return res.json(localStore.getBlogPosts());
    }
    res.status(500).json({ error: err?.message || 'Failed to fetch blog posts' });
  }
});

app.post('/api/blog', requireAuth, async (req, res) => {
  const { title = '', date = '', excerpt = '', content = '', image = '' } = req.body || {};
  try {
    const { data, error } = await supabase.from('blog_posts').insert([{ title, date, excerpt, content, image }]).select();
    if (error) {
      if (isSupabaseNetworkError(error)) {
        const created = localStore.createBlogPost({ title, date, excerpt, content, image });
        return res.json({ id: created.id });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ id: data[0].id });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      const created = localStore.createBlogPost({ title, date, excerpt, content, image });
      return res.json({ id: created.id });
    }
    res.status(500).json({ error: err?.message || 'Failed to create blog post' });
  }
});

app.put('/api/blog/:id', requireAuth, async (req, res) => {
  const { title, date, excerpt, content, image } = req.body || {};
  try {
    const { error } = await supabase.from('blog_posts').update({ title, date, excerpt, content, image }).eq('id', req.params.id);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        localStore.updateBlogPost(Number(req.params.id), { title, date, excerpt, content, image });
        return res.json({ success: true });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      localStore.updateBlogPost(Number(req.params.id), { title, date, excerpt, content, image });
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to update blog post' });
  }
});

app.delete('/api/blog/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase.from('blog_posts').delete().eq('id', req.params.id);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        localStore.deleteBlogPost(Number(req.params.id));
        return res.json({ success: true });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      localStore.deleteBlogPost(Number(req.params.id));
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to delete blog post' });
  }
});

// General Content
app.get('/api/content', async (req, res) => {
  try {
    const { data, error } = await supabase.from('content').select('*');
    if (error) {
      if (isSupabaseNetworkError(error)) {
        return res.json(localStore.getContentMap());
      }
      return res.status(500).json({ error: error.message });
    }
    const contentMap = (data || []).reduce((acc: any, curr: any) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {});
    res.json(contentMap);
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      return res.json(localStore.getContentMap());
    }
    res.status(500).json({ error: err?.message || 'Failed to fetch content' });
  }
});

app.post('/api/content', requireAuth, async (req, res) => {
  const { key, value } = req.body || {};
  if (!key || typeof key !== 'string') {
    return res.status(400).json({ error: 'Invalid content key' });
  }
  const safeValue = typeof value === 'string' ? value : String(value ?? '');
  try {
    const { data: existing, error: fetchError } = await supabase.from('content').select('*').eq('key', key).maybeSingle();
    if (fetchError && isSupabaseNetworkError(fetchError)) {
      localStore.upsertContent(key, safeValue);
      return res.json({ success: true });
    }

    if (existing) {
      const { error } = await supabase.from('content').update({ value: safeValue }).eq('key', key);
      if (error) {
        if (isSupabaseNetworkError(error)) {
          localStore.upsertContent(key, safeValue);
          return res.json({ success: true });
        }
        return res.status(500).json({ error: error.message });
      }
    } else {
      const { error } = await supabase.from('content').insert([{ key, value: safeValue }]);
      if (error) {
        if (isSupabaseNetworkError(error)) {
          localStore.upsertContent(key, safeValue);
          return res.json({ success: true });
        }
        return res.status(500).json({ error: error.message });
      }
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      localStore.upsertContent(key, safeValue);
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to save content' });
  }
});

// Enquiries
app.get('/api/enquiries', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase.from('enquiries').select('*').order('id', { ascending: false });
    if (error) {
      if (isSupabaseNetworkError(error)) {
        return res.json(localStore.getEnquiries());
      }
      return res.status(500).json({ error: error.message });
    }
    res.json(data || []);
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      return res.json(localStore.getEnquiries());
    }
    res.status(500).json({ error: err?.message || 'Failed to fetch enquiries' });
  }
});

app.post('/api/enquiries', async (req, res) => {
  const { name, company, email, phone, message, type = 'contact', attachment } = req.body || {};
  
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const newEnquiry = {
    name: String(name),
    company: company ? String(company) : '',
    email: String(email),
    phone: phone ? String(phone) : '',
    message: String(message),
    type: String(type),
    attachment: attachment ? String(attachment) : null,
    date: new Date().toISOString(),
    status: 'new'
  };

  try {
    const { data, error } = await supabase.from('enquiries').insert([newEnquiry]).select();
    if (error) {
      if (isSupabaseNetworkError(error)) {
        const created = localStore.createEnquiry(newEnquiry);
        return res.status(201).json(created);
      }
      return res.status(500).json({ error: error.message });
    }
    res.status(201).json({ id: data[0].id, ...newEnquiry });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      const created = localStore.createEnquiry(newEnquiry);
      return res.status(201).json(created);
    }
    res.status(500).json({ error: err?.message || 'Failed to create enquiry' });
  }
});

app.put('/api/enquiries/:id', requireAuth, async (req, res) => {
  const { status } = req.body || {};
  try {
    if (status) {
      const { error } = await supabase.from('enquiries').update({ status }).eq('id', req.params.id);
      if (error) {
        if (isSupabaseNetworkError(error)) {
          localStore.updateEnquiryStatus(Number(req.params.id), String(status));
          return res.json({ success: true });
        }
        return res.status(500).json({ error: error.message });
      }
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      if (status) localStore.updateEnquiryStatus(Number(req.params.id), String(status));
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to update enquiry' });
  }
});

app.delete('/api/enquiries/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase.from('enquiries').delete().eq('id', req.params.id);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        localStore.deleteEnquiry(Number(req.params.id));
        return res.json({ success: true });
      }
      return res.status(500).json({ error: error.message });
    }
    res.json({ success: true });
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      localStore.deleteEnquiry(Number(req.params.id));
      return res.json({ success: true });
    }
    res.status(500).json({ error: err?.message || 'Failed to delete enquiry' });
  }
});

export default app;

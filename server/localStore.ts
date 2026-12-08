import fs from 'fs';
import path from 'path';

export interface StoredContentItem {
  id: number;
  key: string;
  value: string;
}

export interface StoredIndustry {
  id: number;
  title: string;
  description: string;
  icon: string;
  items: string | string[];
  image: string;
}

export interface StoredService {
  id: number;
  title: string;
  description: string;
  icon: string;
}

export interface StoredBlogPost {
  id: number;
  title: string;
  date: string;
  excerpt: string;
  content: string;
  image: string;
}

export interface StoredEnquiry {
  id: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  message: string;
  type: string;
  attachment: string | null;
  date: string;
  status: string;
}

export interface StoredUser {
  id: number;
  username: string;
  password: string;
}

interface LocalDatabase {
  users: StoredUser[];
  content: StoredContentItem[];
  industries: StoredIndustry[];
  services: StoredService[];
  blog_posts: StoredBlogPost[];
  enquiries: StoredEnquiry[];
}

const DEFAULT_DB: LocalDatabase = {
  users: [],
  content: [
    { id: 1, key: 'home_hero_title', value: 'China Industrial Sourcing Made Reliable' },
    {
      id: 2,
      key: 'home_hero_subtitle',
      value:
        'End-to-end sourcing, factory verification, quality control, and global logistics for machinery, electronics, agriculture technology, and construction materials.',
    },
    { id: 3, key: 'contact_address', value: '128 Wanshui Road, Hefei, Anhui, China' },
    { id: 4, key: 'contact_phone', value: '+86 0551 6466 2624' },
    { id: 5, key: 'contact_email', value: 'sales@beondt.com' },
    { id: 6, key: 'contact_whatsapp_1', value: '+86 180-5518-2909' },
    { id: 7, key: 'contact_whatsapp_2', value: '+86 157 5518 3636' },
    {
      id: 8,
      key: 'logo_url',
      value: 'https://www.beondt.com/storage/uploads/images/202408/12/1723442689_dkMJhaOnrI.png',
    },
  ],
  industries: [],
  services: [],
  blog_posts: [],
  enquiries: [],
};

const DATA_FILE_PATH = path.resolve(process.cwd(), 'beondt-data.json');

let memoryStore: LocalDatabase | null = null;

function loadStore(): LocalDatabase {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(DATA_FILE_PATH)) {
      const raw = fs.readFileSync(DATA_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      memoryStore = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        content: Array.isArray(parsed.content) ? parsed.content : [...DEFAULT_DB.content],
        industries: Array.isArray(parsed.industries) ? parsed.industries : [],
        services: Array.isArray(parsed.services) ? parsed.services : [],
        blog_posts: Array.isArray(parsed.blog_posts) ? parsed.blog_posts : [],
        enquiries: Array.isArray(parsed.enquiries) ? parsed.enquiries : [],
      };
      return memoryStore;
    }
  } catch (err) {
    console.error('Failed to read local store file, using in-memory defaults:', err);
  }
  memoryStore = JSON.parse(JSON.stringify(DEFAULT_DB));
  return memoryStore!;
}

function saveStore(store: LocalDatabase): void {
  memoryStore = store;
  try {
    fs.writeFileSync(DATA_FILE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    // Filesystem may be read-only in serverless environments; keep in-memory store.
    console.warn('Could not persist local store to disk:', err);
  }
}

function nextId(items: { id: number }[]): number {
  return items.reduce((max, item) => (Number(item.id) > max ? Number(item.id) : max), 0) + 1;
}

export function isSupabaseNetworkError(error: any): boolean {
  if (!error) return false;
  const msg = `${error.message || ''} ${error.details || ''} ${error.code || ''}`.toLowerCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('eai_again') ||
    msg.includes('network')
  );
}

export const localStore = {
  findUser(username: string): StoredUser | undefined {
    const store = loadStore();
    return store.users.find((u) => u.username === username);
  },

  getIndustries(): StoredIndustry[] {
    const store = loadStore();
    return [...store.industries].sort((a, b) => a.id - b.id);
  },

  createIndustry(item: Omit<StoredIndustry, 'id'>): StoredIndustry {
    const store = loadStore();
    const record: StoredIndustry = { id: nextId(store.industries), ...item };
    store.industries.push(record);
    saveStore(store);
    return record;
  },

  updateIndustry(id: number, item: Partial<StoredIndustry>): void {
    const store = loadStore();
    const idx = store.industries.findIndex((i) => Number(i.id) === Number(id));
    if (idx !== -1) {
      store.industries[idx] = { ...store.industries[idx], ...item, id: store.industries[idx].id };
      saveStore(store);
    }
  },

  deleteIndustry(id: number): void {
    const store = loadStore();
    store.industries = store.industries.filter((i) => Number(i.id) !== Number(id));
    saveStore(store);
  },

  getServices(): StoredService[] {
    const store = loadStore();
    return [...store.services].sort((a, b) => a.id - b.id);
  },

  createService(item: Omit<StoredService, 'id'>): StoredService {
    const store = loadStore();
    const record: StoredService = { id: nextId(store.services), ...item };
    store.services.push(record);
    saveStore(store);
    return record;
  },

  updateService(id: number, item: Partial<StoredService>): void {
    const store = loadStore();
    const idx = store.services.findIndex((s) => Number(s.id) === Number(id));
    if (idx !== -1) {
      store.services[idx] = { ...store.services[idx], ...item, id: store.services[idx].id };
      saveStore(store);
    }
  },

  deleteService(id: number): void {
    const store = loadStore();
    store.services = store.services.filter((s) => Number(s.id) !== Number(id));
    saveStore(store);
  },

  getBlogPosts(): StoredBlogPost[] {
    const store = loadStore();
    return [...store.blog_posts].sort((a, b) => b.id - a.id);
  },

  createBlogPost(item: Omit<StoredBlogPost, 'id'>): StoredBlogPost {
    const store = loadStore();
    const record: StoredBlogPost = { id: nextId(store.blog_posts), ...item };
    store.blog_posts.push(record);
    saveStore(store);
    return record;
  },

  updateBlogPost(id: number, item: Partial<StoredBlogPost>): void {
    const store = loadStore();
    const idx = store.blog_posts.findIndex((p) => Number(p.id) === Number(id));
    if (idx !== -1) {
      store.blog_posts[idx] = { ...store.blog_posts[idx], ...item, id: store.blog_posts[idx].id };
      saveStore(store);
    }
  },

  deleteBlogPost(id: number): void {
    const store = loadStore();
    store.blog_posts = store.blog_posts.filter((p) => Number(p.id) !== Number(id));
    saveStore(store);
  },

  getContentMap(): Record<string, string> {
    const store = loadStore();
    return store.content.reduce((acc: Record<string, string>, curr) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {});
  },

  upsertContent(key: string, value: string): void {
    const store = loadStore();
    const existing = store.content.find((c) => c.key === key);
    if (existing) {
      existing.value = value;
    } else {
      store.content.push({ id: nextId(store.content), key, value });
    }
    saveStore(store);
  },

  getEnquiries(): StoredEnquiry[] {
    const store = loadStore();
    return [...store.enquiries].sort((a, b) => b.id - a.id);
  },

  createEnquiry(item: Omit<StoredEnquiry, 'id'>): StoredEnquiry {
    const store = loadStore();
    const record: StoredEnquiry = { id: nextId(store.enquiries), ...item };
    store.enquiries.push(record);
    saveStore(store);
    return record;
  },

  updateEnquiryStatus(id: number, status: string): void {
    const store = loadStore();
    const idx = store.enquiries.findIndex((e) => Number(e.id) === Number(id));
    if (idx !== -1) {
      store.enquiries[idx] = { ...store.enquiries[idx], status };
      saveStore(store);
    }
  },

  deleteEnquiry(id: number): void {
    const store = loadStore();
    store.enquiries = store.enquiries.filter((e) => Number(e.id) !== Number(id));
    saveStore(store);
  },
};

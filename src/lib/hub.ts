// Row types for the hub tables (see supabase/hub.sql).

export type Channel = {
  id: string;
  name: string;
  topic: string;
  admin_only: boolean;
  position: number;
  created_at: string;
};

export type Message = {
  id: string;
  channel_id: string;
  user_id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  /** Client-only: still sending. */
  pending?: boolean;
};

export type Assignment = {
  id: string;
  title: string;
  details: string;
  link: string;
  due_at: string | null;
  archived: boolean;
  created_by: string | null;
  created_at: string;
};

export type Submission = {
  assignment_id: string;
  user_id: string;
  note: string;
  link: string;
  completed_at: string;
};

export type Module = {
  id: string;
  title: string;
  description: string;
  position: number;
  created_at: string;
};

export type Lesson = {
  id: string;
  module_id: string;
  title: string;
  video_url: string;
  body: string;
  position: number;
  created_at: string;
};

export type LessonProgress = { lesson_id: string; user_id: string; completed_at: string };

export type Script = {
  id: string;
  category: string;
  section: string | null;
  title: string;
  body: string;
  position: number;
  created_at: string;
  updated_at: string;
};

/** Small helpers for remembering things in this browser (never required). */
export const local = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(key);
      return v ? (JSON.parse(v) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* private mode etc. */
    }
  },
};

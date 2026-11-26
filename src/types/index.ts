export type ExperienceLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Professional';
export type AccountStatus = 'active' | 'suspended' | 'banned';

export interface UserProfile {
  id: string;
  full_name: string;
  username: string;
  email: string;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string;
  country: string;
  city: string;
  experience_level: ExperienceLevel;
  interests: string[];
  skills: string[];
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
  website_url: string;
  account_status: AccountStatus;
  profile_completed: boolean;
  email_verified: boolean;
  roles: string[];
  last_active_at: string;
  created_at: string;
  settings?: {
    theme: 'dark' | 'light';
    show_online_status: number;
    allow_direct_messages: number;
    profile_visibility: 'public' | 'members' | 'private';
  };
}

export interface PostMedia {
  id: string;
  media_url: string;
  media_type: string;
}

export interface PostItem {
  id: string;
  author_id: string;
  author_username: string;
  author_name: string;
  author_avatar: string | null;
  author_level: string;
  author_country: string;
  post_type: string;
  category: string;
  title: string;
  content: string;
  code_snippet: string;
  code_language: string;
  external_url: string;
  tags: string[];
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
  bookmarked_by_me: boolean;
  media: PostMedia[];
  created_at: string;
}

export interface CommentItem {
  id: string;
  post_id: string;
  author_id: string;
  author_username: string;
  author_name: string;
  author_avatar: string | null;
  parent_id: string | null;
  content: string;
  likes_count: number;
  liked_by_me: boolean;
  created_at: string;
}

export interface ProjectItem {
  id: string;
  owner_id: string;
  owner_username: string;
  owner_name: string;
  owner_avatar: string | null;
  owner_country: string;
  title: string;
  description: string;
  thumbnail_url: string;
  category: string;
  technologies: string[];
  github_url: string;
  live_demo_url: string;
  status: 'Planning' | 'In Development' | 'Completed' | 'Maintenance';
  is_featured: boolean;
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
  bookmarked_by_me: boolean;
  screenshots: { id: string; image_url: string; caption: string }[];
  created_at: string;
}

export interface CommunityItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  logo_url: string;
  cover_url: string;
  category: string;
  visibility: 'public' | 'private';
  rules: string[];
  members_count: number;
  my_status: 'pending' | 'approved' | null;
  my_role: 'admin' | 'moderator' | 'member' | null;
  conversation_id?: string | null;
  locked?: boolean;
}

export interface ConversationMember {
  user_id: string;
  role: 'admin' | 'member';
  username: string;
  full_name: string;
  avatar_url: string | null;
  country: string;
  is_online: boolean;
}

export interface ConversationItem {
  id: string;
  is_group: boolean;
  name: string;
  description: string;
  avatar_url: string;
  community_id: string | null;
  display_name: string;
  display_avatar: string | null;
  unread_count: number;
  my_role: 'admin' | 'member';
  other_user: ConversationMember | null;
  members: ConversationMember[];
  last_message: {
    id: string;
    content: string;
    message_type: string;
    created_at: string;
    sender_username: string;
  } | null;
  last_message_at: string;
}

export interface MessageItem {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_username: string;
  sender_name: string;
  sender_avatar: string | null;
  reply_to_id: string | null;
  reply_content?: string | null;
  reply_sender_name?: string | null;
  message_type: 'text' | 'image' | 'file' | 'code';
  content: string;
  code_language: string;
  attachments: { id: string; file_url: string; file_name: string; file_type: string; file_size: number }[];
  reads: { user_id: string; read_at: string }[];
  created_at: string;
}

export interface QuestionItem {
  id: string;
  author_id: string;
  author_username: string;
  author_name: string;
  author_avatar: string | null;
  title: string;
  body: string;
  code_snippet: string;
  code_language: string;
  screenshot_url: string;
  tags: string[];
  accepted_answer_id: string | null;
  answers_count: number;
  views_count: number;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  actor_id: string | null;
  actor_username?: string;
  actor_name?: string;
  actor_avatar?: string | null;
  type: string;
  title: string;
  message: string;
  link_url: string;
  is_read: boolean;
  created_at: string;
}

export const PROGRAMMING_INTERESTS = [
  'HTML',
  'CSS',
  'JavaScript',
  'TypeScript',
  'PHP',
  'Python',
  'Java',
  'C#',
  'C++',
  'React',
  'Node.js',
  'Flutter',
  'Kotlin',
  'Swift',
  'SQL',
  'Artificial Intelligence',
  'Machine Learning',
  'Cybersecurity',
  'UI/UX Design',
  'Other technologies',
] as const;

export const EXPERIENCE_LEVELS: ExperienceLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'Professional',
];

export const FEED_CATEGORIES = [
  'All Posts',
  'General Programming',
  'Web Development',
  'Mobile Development',
  'Artificial Intelligence',
  'Cybersecurity',
  'Database Development',
  'UI/UX Design',
  'Programming Tutorials',
  'Project Announcements',
] as const;

export const RESOURCE_CATEGORIES = [
  'Web Development',
  'Mobile Development',
  'Backend Development',
  'Frontend Development',
  'Database Management',
  'Artificial Intelligence',
  'Cybersecurity',
  'Software Engineering',
  'UI/UX Design',
] as const;

export const OPPORTUNITY_TYPES = [
  'Freelance',
  'Full-time',
  'Part-time',
  'Internship',
  'Volunteer',
  'Hackathon',
  'Competition',
  'Collaboration',
  'Partnership',
] as const;

export const COUNTRIES = [
  'Malawi',
  'South Africa',
  'Kenya',
  'Nigeria',
  'Zambia',
  'Tanzania',
  'Zimbabwe',
  'Mozambique',
  'Ghana',
  'Rwanda',
  'Uganda',
  'Ethiopia',
  'Egypt',
  'United Kingdom',
  'United States',
  'Canada',
  'Germany',
  'India',
  'Australia',
  'Brazil',
  'Japan',
  'Other',
] as const;

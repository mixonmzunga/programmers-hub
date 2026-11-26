import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Code2,
  FolderGit2,
  Globe2,
  HelpCircle,
  Menu,
  MessageSquare,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Avatar } from '../../components/common/Avatar';

const HERO_IMG = '/src/assets/images/hero_developer_workspace_1795614254500.jpg';
const MALAWI_COLLAB_IMG = '/src/assets/images/community_malawi_collab_1795614254343.jpg';
const PROJECT_WEB_IMG = '/src/assets/images/project_fintech_preview_1795614255105.jpg';
const PROJECT_MOBILE_IMG = '/src/assets/images/project_mobile_preview_1795614255156.jpg';

interface PublicOverview {
  stats: { developers: number; projects: number; communities: number; discussions: number };
  featuredDevelopers: any[];
  featuredProjects: any[];
  popularCommunities: any[];
  latestDiscussions: any[];
}

export function LandingPage() {
  const { user } = useAuth();
  const [data, setData] = useState<PublicOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    apiRequest<PublicOverview>('/api/public/overview')
      .then((res) => setData(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const stats = data?.stats || { developers: 0, projects: 0, communities: 0, discussions: 0 };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B0D12] dark:text-slate-100 overflow-x-clip">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#0B0D12]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-8">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
              className="lg:hidden inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <BrandLogo to="/" size="md" showIcon={false} />
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#home" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <Link to="/explore" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Explore Developers
            </Link>
            <Link to="/projects" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Projects
            </Link>
            <Link to="/communities" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Communities
            </Link>
            <a href="#about" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              About
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-4 shrink-0">
            {user ? (
              <Link
                to="/dashboard"
                className="rounded-lg bg-violet-600 px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/auth/signin"
                  className="text-[11px] sm:text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-1.5 sm:px-2 py-1.5 whitespace-nowrap shrink-0"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth/signup"
                  className="rounded-lg bg-violet-600 px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
                >
                  Join Community
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileNavOpen && (
          <nav className="lg:hidden border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] px-4 py-3 space-y-1">
            {[
              { label: 'Home', href: '#home' },
              { label: 'Explore Developers', to: '/explore' },
              { label: 'Projects Showcase', to: '/projects' },
              { label: 'Communities', to: '/communities' },
              { label: 'Technical Q&A', to: '/questions' },
              { label: 'Opportunities', to: '/opportunities' },
              { label: 'About', href: '#about' },
            ].map((item) =>
              item.href ? (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.to!}
                  onClick={() => setMobileNavOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  {item.label}
                </Link>
              )
            )}
          </nav>
        )}
      </header>

      {/* 1. Hero Section */}
      <section id="home" className="max-w-7xl mx-auto px-4 sm:px-6 pt-7 pb-10 sm:pt-14 sm:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5 sm:space-y-6">
            <p className="text-xs font-mono tracking-wider text-violet-600 dark:text-violet-400">
              CONNECT. CODE. COLLABORATE. CREATE.
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance"
              style={{ fontSize: 'clamp(1.95rem, 4vw, 3.5rem)', lineHeight: 1.08 }}
            >
              Where Developers Connect, Create and Collaborate.
            </h1>
            <p className="text-sm sm:text-lg text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Join a growing community of programmers. Share your ideas, showcase your projects, learn from other
              developers and build the future together.
            </p>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
              <Link
                to={user ? '/dashboard' : '/auth/signup'}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
              >
                <span>JOIN THE COMMUNITY</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/explore"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-white/15 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
              >
                EXPLORE DEVELOPERS
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[220px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#111520] relative">
              <img
                src={HERO_IMG}
                alt="Software developers collaborating over architecture and code"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-end p-4 sm:p-6">
                <div className="text-white">
                  <p className="text-sm font-display font-semibold">Built in Malawi for the global engineering community</p>
                  <p className="text-xs text-slate-300 mt-1">
                    Real-time messaging, technical Q&A, project portfolios, and specialized developer groups.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Live Community Statistics (Strictly from Database) */}
        <div className="mt-8 sm:mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: 'Registered Developers', value: stats.developers },
            { label: 'Published Projects', value: stats.projects },
            { label: 'Programming Communities', value: stats.communities },
            { label: 'Active Discussions', value: stats.discussions },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] px-4 py-3.5 sm:px-5 sm:py-4"
            >
              <p className="text-xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white tabular-nums">
                {loading ? '—' : stat.value.toLocaleString()}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Featured Developers */}
      <section className="border-t border-slate-200 dark:border-white/[0.06] py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 mb-6 sm:mb-7">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
                Featured Developers
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Engineers, designers, and learners building across Malawi and around the world.
              </p>
            </div>
            <Link to="/explore" className="text-sm font-medium text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0">
              Browse directory
            </Link>
          </div>

          {data && data.featuredDevelopers.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.featuredDevelopers.map((dev) => (
                <Link
                  key={dev.id}
                  to={`/profile/${dev.username}`}
                  className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 hover:border-violet-500/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Avatar name={dev.full_name} src={dev.avatar_url} size="md" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{dev.full_name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        @{dev.username} · {dev.country}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                    {dev.bio || `${dev.experience_level} developer building on Programmers Hub.`}
                  </p>
                  <p className="mt-3 text-xs text-slate-500 tabular-nums">
                    {dev.followers_count} followers · {dev.projects_count} projects
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                  Be among the first featured developers
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Create your developer profile to showcase your stack, open-source repositories, and technical posts.
                </p>
              </div>
              <Link
                to="/auth/signup"
                className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
              >
                Create Profile
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 4. Featured Projects */}
      <section className="border-t border-slate-200 dark:border-white/[0.06] py-10 sm:py-14 bg-slate-100/60 dark:bg-[#0E1119]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 mb-6 sm:mb-7">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
                Featured Projects
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Production software, tools, and open-source builds shared by community members.
              </p>
            </div>
            <Link to="/projects" className="text-sm font-medium text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0">
              All projects
            </Link>
          </div>

          {data && data.featuredProjects.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {data.featuredProjects.map((proj) => (
                <Link
                  key={proj.id}
                  to="/projects"
                  className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] overflow-hidden hover:border-violet-500/40 transition-colors"
                >
                  <img
                    src={proj.thumbnail_url || PROJECT_WEB_IMG}
                    alt={proj.title}
                    referrerPolicy="no-referrer"
                    className="h-44 w-full object-cover border-b border-slate-200 dark:border-white/[0.06]"
                  />
                  <div className="p-5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {proj.category} · {proj.status}
                    </p>
                    <h3 className="mt-1 text-base font-display font-semibold text-slate-900 dark:text-white">
                      {proj.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">{proj.description}</p>
                    <p className="mt-3 text-xs text-slate-500 tabular-nums">
                      By @{proj.owner_username} · {proj.likes_count} likes · {proj.comments_count} comments
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] overflow-hidden">
                <img
                  src={PROJECT_WEB_IMG}
                  alt="Web engineering project showcase preview"
                  referrerPolicy="no-referrer"
                  className="h-52 w-full object-cover"
                />
                <div className="p-5">
                  <p className="text-xs text-slate-500">Web & API Systems · Portfolio Showcase</p>
                  <h3 className="mt-1 text-lg font-display font-semibold text-slate-900 dark:text-white">
                    Present your web apps, APIs, and dashboards
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Attach screenshots, link GitHub repositories and live demos, and collect direct technical feedback.
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] overflow-hidden">
                <img
                  src={PROJECT_MOBILE_IMG}
                  alt="Mobile engineering project showcase preview"
                  referrerPolicy="no-referrer"
                  className="h-52 w-full object-cover"
                />
                <div className="p-5">
                  <p className="text-xs text-slate-500">Mobile & Cross-Platform · Flutter & Kotlin</p>
                  <h3 className="mt-1 text-lg font-display font-semibold text-slate-900 dark:text-white">
                    Publish mobile builds and find collaborators
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Track project status from planning through maintenance and connect directly with co-builders.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. Popular Programming Communities */}
      <section className="border-t border-slate-200 dark:border-white/[0.06] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[260px] rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10">
              <img
                src={MALAWI_COLLAB_IMG}
                alt="Malawi and African software developers collaborating"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
                Popular Programming Communities
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Join regional hubs like Malawi Developers alongside language-specific engineering groups.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(data?.popularCommunities || []).map((comm) => (
                <Link
                  key={comm.id}
                  to={`/communities/${comm.slug}`}
                  className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 hover:border-violet-500/40 transition-colors"
                >
                  <p className="text-xs text-slate-500">{comm.category}</p>
                  <h3 className="mt-0.5 text-sm font-display font-semibold text-slate-900 dark:text-white">
                    {comm.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{comm.description}</p>
                  <p className="mt-2 text-xs text-violet-600 dark:text-violet-400 tabular-nums">
                    {comm.members_count} members
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Latest Community Discussions */}
      <section className="border-t border-slate-200 dark:border-white/[0.06] py-10 sm:py-14 bg-slate-100/60 dark:bg-[#0E1119]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
                Latest Community Discussions
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Recent posts, code snippets, and engineering notes from the live feed.
              </p>
            </div>
            <Link to="/feed" className="text-sm font-medium text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0">
              View feed
            </Link>
          </div>

          {data && data.latestDiscussions.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-white/[0.08] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520]">
              {data.latestDiscussions.map((post) => (
                <Link key={post.id} to="/feed" className="block p-4 sm:p-5 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                  <p className="text-xs text-slate-500">
                    @{post.author_username} · {post.category} · {new Date(post.created_at + 'Z').toLocaleDateString()}
                  </p>
                  <h3 className="mt-1 text-base font-display font-semibold text-slate-900 dark:text-white">
                    {post.title || post.content.slice(0, 90)}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {post.likes_count} likes · {post.comments_count} comments
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No discussions have been published yet. Sign up to start the first technical conversation.
              </p>
              <Link to="/feed" className="text-sm font-medium text-violet-600 dark:text-violet-400 hover:underline shrink-0">
                Open Feed
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 7 & 8. Why Join Programmers Hub & Community Benefits */}
      <section id="about" className="border-t border-slate-200 dark:border-white/[0.06] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
              Why join Programmers Hub
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Built as one unified workspace for Malawi’s growing software ecosystem and international engineering peers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-7 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6">
              <MessageSquare className="h-5 w-5 text-violet-500 mb-3" />
              <h3 className="text-lg font-display font-semibold text-slate-900 dark:text-white">
                01. Real-Time Private & Group Messaging
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Collaborate directly with fellow developers using instant WebSocket delivery, code snippet sharing, file
                attachments, typing indicators, read receipts, and dedicated community channels.
              </p>
            </div>
            <div className="md:col-span-5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6">
              <FolderGit2 className="h-5 w-5 text-blue-500 mb-3" />
              <h3 className="text-lg font-display font-semibold text-slate-900 dark:text-white">
                02. Developer Project Portfolios
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Publish live demos, GitHub repositories, and screenshots so recruiters and collaborators can inspect your
                real engineering work.
              </p>
            </div>
            <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6">
              <HelpCircle className="h-5 w-5 text-violet-500 mb-3" />
              <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                03. Technical Q&A Knowledge Base
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Ask architecture or debugging questions, attach code, vote on solutions, and mark accepted answers.
              </p>
            </div>
            <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6">
              <Users className="h-5 w-5 text-blue-500 mb-3" />
              <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                04. Specialized Tech Communities
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Participate in public or private groups with dedicated announcements, rules, resources, and group chat.
              </p>
            </div>
            <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6">
              <Globe2 className="h-5 w-5 text-violet-500 mb-3" />
              <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                05. Opportunities & Learning Library
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Discover remote jobs, internships, hackathons, and curated tutorials across nine technical disciplines.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Community Voices & Founding Principles */}
      <section className="border-t border-slate-200 dark:border-white/[0.06] py-14 bg-slate-100/60 dark:bg-[#0E1119]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Built for practical developer growth
          </h2>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: Code2,
                title: 'From Lilongwe & Blantyre to the World',
                body: 'Designed to give Malawian developers, university students, and self-taught coders direct visibility alongside an international peer network.',
              },
              {
                icon: ShieldCheck,
                title: 'Verified Security & Moderation',
                body: 'Protected by server-enforced role permissions, private conversation access controls, and active community moderation.',
              },
              {
                icon: Users,
                title: 'Real Collaboration, Zero Noise',
                body: 'Every post, project, and question is structured around real code, verifiable links, and constructive peer review.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-6"
                >
                  <Icon className="h-5 w-5 text-violet-500 mb-3" />
                  <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 10. Final CTA */}
      <section className="border-t border-slate-200 dark:border-white/[0.06] py-12 sm:py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="text-2xl sm:text-4xl font-display font-bold text-slate-900 dark:text-white text-balance">
            Ready to ship with a global community of programmers?
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Create your free developer account, complete your technical profile, and start collaborating today.
          </p>
          <div className="mt-7 flex flex-col sm:flex-row justify-center gap-3">
            <Link
              to={user ? '/dashboard' : '/auth/signup'}
              className="rounded-lg bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition-colors text-center"
            >
              {user ? 'Go to Dashboard' : 'Create Free Account'}
            </Link>
            <Link
              to="/auth/signin"
              className="rounded-lg border border-slate-300 dark:border-white/15 px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 text-center"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>

      {/* 11. Footer */}
      <footer className="border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#090B10] py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
          <div>
            <BrandLogo to="/" size="sm" />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              CONNECT. CODE. COLLABORATE. CREATE. · Empowering Malawi & global software engineers.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2.5 text-xs font-medium text-slate-600 dark:text-slate-400">
            <Link to="/explore" className="hover:text-slate-900 dark:hover:text-white">Explore</Link>
            <Link to="/projects" className="hover:text-slate-900 dark:hover:text-white">Projects</Link>
            <Link to="/communities" className="hover:text-slate-900 dark:hover:text-white">Communities</Link>
            <Link to="/questions" className="hover:text-slate-900 dark:hover:text-white">Q&A</Link>
            <Link to="/opportunities" className="hover:text-slate-900 dark:hover:text-white">Opportunities</Link>
            <Link to="/resources" className="hover:text-slate-900 dark:hover:text-white">Resources</Link>
          </div>
          <p className="text-xs text-slate-500">© {new Date().getFullYear()} PROGRAMMERS HUB</p>
        </div>
      </footer>
    </div>
  );
}

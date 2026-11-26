-- PROGRAMMERS HUB - Row Level Security (RLS) Policies & Authorization Helpers

-- Security-definer helper functions to prevent recursion and privilege escalation
CREATE OR REPLACE FUNCTION public.has_role(target_user_id UUID, role_name TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = target_user_id
      AND r.name = role_name
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_moderator(target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(target_user_id, 'super_admin')
      OR public.has_role(target_user_id, 'moderator');
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_member(conv_id UUID, target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members cm
    WHERE cm.conversation_id = conv_id AND cm.user_id = target_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_community_member(comm_id UUID, target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.community_members cm
    WHERE cm.community_id = comm_id
      AND cm.user_id = target_user_id
      AND cm.status = 'approved'
  );
$$;

-- Enable RLS across all tables
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_technologies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunity_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunity_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- Profiles: public read for active accounts; users edit only their own; admins can manage status
CREATE POLICY "profiles_public_read" ON public.profiles
  FOR SELECT USING (account_status = 'active' OR auth.uid() = id OR public.is_admin_or_moderator(auth.uid()));

CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND account_status = (SELECT account_status FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "profiles_admin_update" ON public.profiles
  FOR UPDATE USING (public.is_admin_or_moderator(auth.uid()));

-- Roles & User Roles: strictly no self-escalation! Only super_admin mutates user_roles.
CREATE POLICY "roles_read_all" ON public.roles FOR SELECT USING (TRUE);
CREATE POLICY "user_roles_read" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin_or_moderator(auth.uid()));
CREATE POLICY "user_roles_super_admin_write" ON public.user_roles
  FOR ALL USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- User Settings
CREATE POLICY "user_settings_own" ON public.user_settings
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Posts & Social
CREATE POLICY "posts_read" ON public.posts FOR SELECT USING (NOT is_deleted);
CREATE POLICY "posts_insert" ON public.posts FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY "posts_update_own" ON public.posts
  FOR UPDATE USING (auth.uid() = author_id OR public.is_admin_or_moderator(auth.uid()));
CREATE POLICY "posts_delete_own" ON public.posts
  FOR DELETE USING (auth.uid() = author_id OR public.is_admin_or_moderator(auth.uid()));

CREATE POLICY "comments_read" ON public.comments FOR SELECT USING (NOT is_deleted);
CREATE POLICY "comments_insert" ON public.comments FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY "comments_modify_own" ON public.comments
  FOR ALL USING (auth.uid() = author_id OR public.is_admin_or_moderator(auth.uid()));

CREATE POLICY "post_likes_read" ON public.post_likes FOR SELECT USING (TRUE);
CREATE POLICY "post_likes_own" ON public.post_likes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "follows_read" ON public.follows FOR SELECT USING (TRUE);
CREATE POLICY "follows_own" ON public.follows
  FOR ALL USING (auth.uid() = follower_id) WITH CHECK (auth.uid() = follower_id);

CREATE POLICY "bookmarks_own" ON public.bookmarks
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Projects
CREATE POLICY "projects_read" ON public.projects FOR SELECT USING (TRUE);
CREATE POLICY "projects_insert" ON public.projects FOR INSERT WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "projects_update" ON public.projects
  FOR UPDATE USING (auth.uid() = owner_id OR public.is_admin_or_moderator(auth.uid()));
CREATE POLICY "projects_delete" ON public.projects
  FOR DELETE USING (auth.uid() = owner_id OR public.is_admin_or_moderator(auth.uid()));

-- Communities (private communities restrict content to approved members)
CREATE POLICY "communities_read" ON public.communities
  FOR SELECT USING (visibility = 'public' OR public.is_community_member(id, auth.uid()) OR public.is_admin_or_moderator(auth.uid()));
CREATE POLICY "communities_insert" ON public.communities
  FOR INSERT WITH CHECK (auth.uid() = created_by);

CREATE POLICY "community_posts_read" ON public.community_posts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = community_id
        AND (c.visibility = 'public' OR public.is_community_member(c.id, auth.uid()))
    )
  );
CREATE POLICY "community_posts_insert" ON public.community_posts
  FOR INSERT WITH CHECK (auth.uid() = author_id AND public.is_community_member(community_id, auth.uid()));

-- Conversations & Messages: strictly restricted to participants
CREATE POLICY "conversations_read_member" ON public.conversations
  FOR SELECT USING (public.is_conversation_member(id, auth.uid()));
CREATE POLICY "conversations_insert_auth" ON public.conversations
  FOR INSERT WITH CHECK (auth.uid() = created_by);

CREATE POLICY "conversation_members_read" ON public.conversation_members
  FOR SELECT USING (public.is_conversation_member(conversation_id, auth.uid()));

CREATE POLICY "messages_read_member" ON public.messages
  FOR SELECT USING (public.is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY "messages_insert_member" ON public.messages
  FOR INSERT WITH CHECK (auth.uid() = sender_id AND public.is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY "messages_delete_own" ON public.messages
  FOR UPDATE USING (auth.uid() = sender_id AND public.is_conversation_member(conversation_id, auth.uid()));

-- Questions & Answers
CREATE POLICY "questions_read" ON public.questions FOR SELECT USING (TRUE);
CREATE POLICY "questions_write" ON public.questions FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY "questions_update_own" ON public.questions
  FOR UPDATE USING (auth.uid() = author_id OR public.is_admin_or_moderator(auth.uid()));

CREATE POLICY "answers_read" ON public.answers FOR SELECT USING (TRUE);
CREATE POLICY "answers_insert" ON public.answers FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY "answers_update_own" ON public.answers
  FOR UPDATE USING (auth.uid() = author_id OR public.is_admin_or_moderator(auth.uid()));

-- Notifications: strict user ownership
CREATE POLICY "notifications_own" ON public.notifications
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "notification_prefs_own" ON public.notification_preferences
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Opportunities & Resources
CREATE POLICY "opportunities_read" ON public.opportunities FOR SELECT USING (is_active OR auth.uid() = publisher_id);
CREATE POLICY "opportunities_insert" ON public.opportunities FOR INSERT WITH CHECK (auth.uid() = publisher_id);
CREATE POLICY "resources_read" ON public.resources FOR SELECT USING (status = 'approved' OR auth.uid() = submitted_by OR public.is_admin_or_moderator(auth.uid()));
CREATE POLICY "resources_insert" ON public.resources FOR INSERT WITH CHECK (auth.uid() = submitted_by);

-- Admin & Moderation
CREATE POLICY "reports_insert" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "reports_admin_read" ON public.reports
  FOR ALL USING (public.is_admin_or_moderator(auth.uid()) OR auth.uid() = reporter_id);
CREATE POLICY "moderation_actions_admin" ON public.moderation_actions
  FOR ALL USING (public.is_admin_or_moderator(auth.uid()));
CREATE POLICY "announcements_read" ON public.announcements FOR SELECT USING (is_active OR public.is_admin_or_moderator(auth.uid()));
CREATE POLICY "announcements_admin_write" ON public.announcements
  FOR ALL USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "audit_logs_super_admin" ON public.audit_logs
  FOR SELECT USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "platform_settings_read" ON public.platform_settings FOR SELECT USING (TRUE);
CREATE POLICY "platform_settings_super_admin" ON public.platform_settings
  FOR ALL USING (public.has_role(auth.uid(), 'super_admin'));

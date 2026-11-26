import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCheck,
  Code,
  FileText,
  Info,
  MessageSquare,
  Paperclip,
  Plus,
  Reply,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, uploadFile } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { Avatar } from '../../components/common/Avatar';
import { CodeBlock } from '../../components/common/CodeBlock';
import { EmptyState } from '../../components/common/EmptyState';
import type { ConversationItem, MessageItem } from '../../types';

export function MessagesPage() {
  const { user, onlineUserIds, notifyToast, subscribeWs, sendWs } = useAuth();
  const [params] = useSearchParams();

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(params.get('conversation'));
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [sharedFiles, setSharedFiles] = useState<any[]>([]);
  const [searchConv, setSearchConv] = useState('');
  const [showInfoPanel, setShowInfoPanel] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});

  // Composer
  const [text, setText] = useState('');
  const [codeMode, setCodeMode] = useState(false);
  const [codeLang, setCodeLang] = useState('typescript');
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [attachments, setAttachments] = useState<{ url: string; name: string; type: string; size: number }[]>([]);
  const [sending, setSending] = useState(false);

  // Modals: Start DM / Create Group / Add Member
  const [dmModal, setDmModal] = useState(false);
  const [groupModal, setGroupModal] = useState(false);
  const [addMemberModal, setAddMemberModal] = useState(false);
  const [developers, setDevelopers] = useState<any[]>([]);
  const [devSearch, setDevSearch] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<string[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiRequest<{ conversations: ConversationItem[] }>('/api/conversations');
      setConversations(res.conversations);
      if (!selectedId && res.conversations.length > 0 && window.innerWidth >= 1024) {
        setSelectedId(res.conversations[0].id);
      }
    } catch {}
  }, [selectedId]);

  const loadMessages = useCallback(async (convId: string) => {
    try {
      const res = await apiRequest<{ messages: MessageItem[]; sharedFiles: any[] }>(
        `/api/conversations/${convId}/messages`
      );
      setMessages(res.messages);
      setSharedFiles(res.sharedFiles);
      setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c)));
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  }, [notifyToast]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    const convParam = params.get('conversation');
    if (convParam) setSelectedId(convParam);
  }, [params]);

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    }
  }, [selectedId, loadMessages]);

  // Real-time WebSocket updates
  useEffect(() => {
    return subscribeWs((event, payload) => {
      if (event === 'message:new') {
        const msg = payload as MessageItem;
        if (msg.conversation_id === selectedId) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
        }
        loadConversations();
      } else if (event === 'message:deleted') {
        if (payload.conversationId === selectedId) {
          setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
        }
      } else if (event === 'message:read') {
        if (payload.conversationId === selectedId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === payload.messageId && !m.reads.some((r) => r.user_id === payload.userId)
                ? { ...m, reads: [...m.reads, { user_id: payload.userId, read_at: new Date().toISOString() }] }
                : m
            )
          );
        }
      } else if (event === 'typing:start') {
        if (payload.conversationId === selectedId) {
          setTypingUsers((prev) => ({ ...prev, [payload.userId]: payload.fullName }));
        }
      } else if (event === 'typing:stop') {
        if (payload.conversationId === selectedId) {
          setTypingUsers((prev) => {
            const copy = { ...prev };
            delete copy[payload.userId];
            return copy;
          });
        }
      }
    });
  }, [subscribeWs, selectedId, loadConversations]);

  useEffect(() => {
    if (dmModal || groupModal || addMemberModal) {
      apiRequest<{ developers: any[] }>(`/api/profiles?q=${encodeURIComponent(devSearch)}`)
        .then((res) => setDevelopers(res.developers.filter((d) => d.id !== user?.id)))
        .catch(() => {});
    }
  }, [dmModal, groupModal, addMemberModal, devSearch, user?.id]);

  const activeConv = conversations.find((c) => c.id === selectedId) || null;

  const handleTyping = (value: string) => {
    setText(value);
    if (!selectedId) return;
    sendWs('typing:start', { conversationId: selectedId });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      sendWs('typing:stop', { conversationId: selectedId });
    }, 1500);
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadFile(file);
      setAttachments((prev) => [...prev, uploaded]);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || (!text.trim() && attachments.length === 0)) return;
    setSending(true);
    try {
      const msgType = codeMode
        ? 'code'
        : attachments[0]?.type.startsWith('image/')
        ? 'image'
        : attachments.length > 0
        ? 'file'
        : 'text';
      const res = await apiRequest<{ message: MessageItem }>(`/api/conversations/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: text.trim(),
          message_type: msgType,
          code_language: codeMode ? codeLang : '',
          reply_to_id: replyTo?.id || null,
          attachments,
        }),
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setText('');
      setAttachments([]);
      setReplyTo(null);
      setCodeMode(false);
      sendWs('typing:stop', { conversationId: selectedId });
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err: any) {
      notifyToast('error', err.message);
    } finally {
      setSending(false);
    }
  };

  const deleteMessage = async (msgId: string) => {
    try {
      await apiRequest(`/api/messages/${msgId}`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const startDm = async (targetUserId: string) => {
    try {
      const res = await apiRequest<{ conversationId: string }>('/api/conversations/direct', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      setDmModal(false);
      await loadConversations();
      setSelectedId(res.conversationId);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ conversationId: string }>('/api/conversations/group', {
        method: 'POST',
        body: JSON.stringify({
          name: groupName,
          description: groupDesc,
          memberIds: selectedGroupMembers,
        }),
      });
      setGroupModal(false);
      setGroupName('');
      setGroupDesc('');
      setSelectedGroupMembers([]);
      await loadConversations();
      setSelectedId(res.conversationId);
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const addMemberToGroup = async (userId: string) => {
    if (!selectedId) return;
    try {
      await apiRequest(`/api/conversations/${selectedId}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      setAddMemberModal(false);
      await loadConversations();
      notifyToast('success', 'Participant added.');
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const removeMemberFromGroup = async (userId: string) => {
    if (!selectedId) return;
    try {
      await apiRequest(`/api/conversations/${selectedId}/members/${userId}`, { method: 'DELETE' });
      await loadConversations();
    } catch (err: any) {
      notifyToast('error', err.message);
    }
  };

  const filteredConversations = conversations.filter((c) =>
    c.display_name.toLowerCase().includes(searchConv.toLowerCase())
  );
  const typingNames = Object.values(typingUsers);

  return (
    <AppShell title="Messages" fullWidth>
      <div className="h-[calc(100dvh-7.25rem)] lg:h-[calc(100dvh-3.5rem)] flex overflow-hidden relative">
        {/* LEFT: Conversations List */}
        <section
          className={`${
            selectedId ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-80 shrink-0 flex-col border-r border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] min-w-0`}
        >
          <div className="p-3.5 border-b border-slate-200 dark:border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-bold">Messages</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDmModal(true)}
                  title="New Private Chat"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setGroupModal(true)}
                  title="Create Group Chat"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Users className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchConv}
                onChange={(e) => setSearchConv(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-white/[0.05]">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No conversations yet. Start a direct chat or group conversation above.
              </div>
            ) : (
              filteredConversations.map((c) => {
                const isOtherOnline = c.other_user ? onlineUserIds.has(c.other_user.user_id) : false;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-3.5 flex items-center gap-3 transition-colors ${
                      selectedId === c.id
                        ? 'bg-violet-600/12 dark:bg-violet-600/20'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <Avatar name={c.display_name} src={c.display_avatar} size="md" isOnline={isOtherOnline} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold truncate text-slate-900 dark:text-white">
                          {c.display_name}
                        </p>
                        {c.unread_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-violet-600 text-[10px] font-bold text-white tabular-nums">
                            {c.unread_count}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {c.last_message ? c.last_message.content : c.is_group ? 'Group conversation' : 'Start chatting'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* CENTER: Active Thread */}
        <section
          className={`${
            selectedId ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-w-0 bg-slate-50 dark:bg-[#0B0D12]`}
        >
          {activeConv ? (
            <>
              <div className="h-14 px-3 sm:px-4 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => setSelectedId(null)}
                    className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-white/10 shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <Avatar
                    name={activeConv.display_name}
                    src={activeConv.display_avatar}
                    size="sm"
                    isOnline={activeConv.other_user ? onlineUserIds.has(activeConv.other_user.user_id) : false}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{activeConv.display_name}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {typingNames.length > 0
                        ? `${typingNames.join(', ')} typing...`
                        : activeConv.is_group
                        ? `${activeConv.members.length} participants`
                        : activeConv.other_user && onlineUserIds.has(activeConv.other_user.user_id)
                        ? 'Online'
                        : 'Offline'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Conversation info"
                  onClick={() => setShowInfoPanel((v) => !v)}
                  className={`inline-flex p-2 rounded-lg border transition-colors shrink-0 ${
                    showInfoPanel
                      ? 'border-violet-500 bg-violet-500/10 text-violet-600 dark:text-violet-300'
                      : 'border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
                {messages.map((m) => {
                  const mine = m.sender_id === user?.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[88%] sm:max-w-[70%] min-w-0 space-y-1 ${mine ? 'items-end' : 'items-start'} flex flex-col`}>
                        {!mine && (
                          <span className="text-[11px] text-slate-500 px-1">{m.sender_name}</span>
                        )}
                        <div
                          className={`rounded-xl px-3.5 py-2.5 text-sm max-w-full min-w-0 overflow-hidden ${
                            mine
                              ? 'bg-violet-600 text-white'
                              : 'bg-white dark:bg-[#161B28] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {m.reply_content && (
                            <div className="mb-2 rounded border-l-2 border-white/40 bg-black/20 px-2.5 py-1 text-xs opacity-90">
                              <p className="font-semibold">{m.reply_sender_name}</p>
                              <p className="truncate">{m.reply_content}</p>
                            </div>
                          )}

                          {m.message_type === 'code' ? (
                            <CodeBlock code={m.content} language={m.code_language || 'typescript'} />
                          ) : (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                          )}

                          {m.attachments?.map((att) =>
                            att.file_type.startsWith('image/') ? (
                              <img
                                key={att.id}
                                src={att.file_url}
                                alt={att.file_name}
                                className="mt-2 max-h-60 rounded-lg object-cover"
                              />
                            ) : (
                              <a
                                key={att.id}
                                href={att.file_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-2 flex items-center gap-2 rounded-lg bg-black/20 px-3 py-2 text-xs hover:underline"
                              >
                                <FileText className="h-4 w-4 shrink-0" />
                                <span className="truncate">{att.file_name}</span>
                              </a>
                            )
                          )}
                        </div>

                        <div className="flex items-center gap-2 px-1 text-[10px] text-slate-500">
                          <span className="tabular-nums">
                            {new Date(m.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {mine && m.reads?.length > 0 && <CheckCheck className="h-3 w-3 text-blue-400" />}
                          <button type="button" onClick={() => setReplyTo(m)} className="hover:text-violet-400">
                            <Reply className="h-3 w-3" />
                          </button>
                          {mine && (
                            <button type="button" onClick={() => deleteMessage(m.id)} className="hover:text-red-400">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="p-2.5 sm:p-3 border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] space-y-2 shrink-0"
              >
                {replyTo && (
                  <div className="flex items-center justify-between text-xs bg-slate-100 dark:bg-white/5 px-3 py-1.5 rounded-lg gap-2">
                    <span className="truncate">Replying to {replyTo.sender_name}: {replyTo.content}</span>
                    <button type="button" onClick={() => setReplyTo(null)} className="shrink-0">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((a, idx) => (
                      <div key={idx} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600/20 px-2.5 py-1 text-xs">
                        <span className="truncate max-w-[140px]">{a.name}</span>
                        <button
                          type="button"
                          onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {codeMode && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-violet-600 dark:text-violet-400">Sending as code block</span>
                    <select
                      value={codeLang}
                      onChange={(e) => setCodeLang(e.target.value)}
                      className="rounded border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-2 py-1 font-mono"
                    >
                      <option value="typescript">typescript</option>
                      <option value="python">python</option>
                      <option value="php">php</option>
                      <option value="sql">sql</option>
                      <option value="bash">bash</option>
                    </select>
                  </div>
                )}

                <div className="flex items-end gap-1.5 sm:gap-2 min-w-0">
                  <label className="p-2 sm:p-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0">
                    <Paperclip className="h-4 w-4" />
                    <input type="file" onChange={handleFileAttach} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => setCodeMode((v) => !v)}
                    aria-label="Toggle code snippet mode"
                    className={`p-2 sm:p-2.5 rounded-lg border shrink-0 ${
                      codeMode
                        ? 'border-violet-500 text-violet-600 dark:text-violet-400 bg-violet-500/10'
                        : 'border-slate-200 dark:border-white/10 text-slate-500'
                    }`}
                  >
                    <Code className="h-4 w-4" />
                  </button>
                  <textarea
                    rows={codeMode ? 3 : 1}
                    value={text}
                    onChange={(e) => handleTyping(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !codeMode) {
                        e.preventDefault();
                        handleSend(e);
                      }
                    }}
                    placeholder={codeMode ? 'Paste code snippet...' : 'Write a message...'}
                    className={`flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm resize-none ${
                      codeMode ? 'font-mono text-xs' : ''
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label="Send message"
                    className="rounded-lg bg-violet-600 p-2 sm:p-2.5 text-white hover:bg-violet-500 shrink-0 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6">
              <EmptyState
                icon={MessageSquare}
                title="Select a conversation"
                description="Choose an existing thread or start a new private or group conversation with fellow developers."
                actionLabel="New Direct Message"
                onAction={() => setDmModal(true)}
              />
            </div>
          )}
        </section>

        {/* RIGHT: Conversation Info (Slide-over on mobile/tablet, docked on xl+) */}
        {activeConv && showInfoPanel && (
          <div className="fixed inset-0 z-50 xl:static xl:inset-auto xl:z-auto flex justify-end xl:block">
            <div
              className="fixed inset-0 bg-black/50 xl:hidden"
              onClick={() => setShowInfoPanel(false)}
            />
            <aside className="relative w-72 max-w-[85vw] h-full flex flex-col border-l border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520] p-4 overflow-y-auto space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-display font-semibold truncate">{activeConv.display_name}</h3>
                  {activeConv.description && <p className="mt-1 text-xs text-slate-500">{activeConv.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setShowInfoPanel(false)}
                  aria-label="Close conversation info"
                  className="xl:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-slate-500">Participants ({activeConv.members.length})</p>
                  {activeConv.is_group && activeConv.my_role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => setAddMemberModal(true)}
                      className="text-xs text-violet-600 dark:text-violet-400 hover:underline inline-flex items-center gap-1"
                    >
                      <UserPlus className="h-3 w-3" /> Add
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {activeConv.members.map((m) => (
                    <div key={m.user_id} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar name={m.full_name} src={m.avatar_url} size="xs" isOnline={onlineUserIds.has(m.user_id)} />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{m.full_name}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            @{m.username} {m.role === 'admin' ? '· Admin' : ''}
                          </p>
                        </div>
                      </div>
                      {activeConv.is_group && activeConv.my_role === 'admin' && m.user_id !== user?.id && (
                        <button
                          type="button"
                          onClick={() => removeMemberFromGroup(m.user_id)}
                          className="text-[10px] text-red-500 dark:text-red-400 hover:underline shrink-0"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2">Shared Files ({sharedFiles.length})</p>
                {sharedFiles.length === 0 ? (
                  <p className="text-xs text-slate-500">No files shared yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {sharedFiles.map((f) => (
                      <a
                        key={f.id}
                        href={f.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400 hover:underline truncate"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{f.file_name}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Start Direct Message Modal */}
      {dmModal && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-5 space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-semibold">Start Private Conversation</h3>
              <button type="button" onClick={() => setDmModal(false)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="search"
              value={devSearch}
              onChange={(e) => setDevSearch(e.target.value)}
              placeholder="Search developers by name or username..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <div className="max-h-72 overflow-y-auto space-y-1">
              {developers.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No other developers found.</p>
              ) : (
                developers.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => startDm(d.id)}
                    className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-left"
                  >
                    <Avatar name={d.full_name} src={d.avatar_url} size="sm" isOnline={onlineUserIds.has(d.id)} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{d.full_name}</p>
                      <p className="text-xs text-slate-500 truncate">@{d.username} · {d.country}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {groupModal && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <form
            onSubmit={createGroup}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-5 space-y-3 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-semibold">Create Group Conversation</h3>
              <button type="button" onClick={() => setGroupModal(false)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. Lilongwe TypeScript Guild)"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="Group description"
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D12] px-3 py-2 text-sm"
            />
            <p className="text-xs font-medium text-slate-500">Select participants:</p>
            <div className="max-h-48 overflow-y-auto space-y-1 border border-slate-200 dark:border-white/10 rounded-lg p-2">
              {developers.map((d) => {
                const checked = selectedGroupMembers.includes(d.id);
                return (
                  <label key={d.id} className="flex items-center gap-2.5 p-1.5 rounded hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedGroupMembers((prev) =>
                          checked ? prev.filter((id) => id !== d.id) : [...prev, d.id]
                        )
                      }
                    />
                    <span>{d.full_name} (@{d.username})</span>
                  </label>
                );
              })}
            </div>
            <button type="submit" className="w-full rounded-lg bg-violet-600 py-2 text-sm font-semibold text-white">
              Create Group
            </button>
          </form>
        </div>
      )}

      {/* Add Participant Modal */}
      {addMemberModal && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111520] p-4 sm:p-5 space-y-3 my-auto max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-semibold">Add Participant</h3>
              <button type="button" onClick={() => setAddMemberModal(false)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1">
              {developers.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => addMemberToGroup(d.id)}
                  className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-left text-sm"
                >
                  <Avatar name={d.full_name} src={d.avatar_url} size="xs" />
                  <span className="truncate">{d.full_name} (@{d.username})</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

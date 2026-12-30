
import { useState, type FormEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import {
  Bot,
  Send,
  Sparkles,
  Package,
  TrendingUp,
  ShoppingCart,
  BarChart3,
  ShieldCheck,
  Plus,
  MessageSquare,
  User,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'

import { usePermissions } from '../context/PermissionContext'
import {
  PERMISSIONS,
  type Permission,
} from '../config/permissions'
import { getApiErrorMessage } from '../services/api'
import { sendAIMessage } from '../services/aiService'

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
}

const suggestions: Array<{
  title: string
  description: string
  icon: typeof Package
  prompt: string
  permission: Permission
}> = [
  {
    title: 'Check low stock',
    description: 'Find products that need restocking.',
    icon: Package,
    prompt: 'Show me all products with low stock.',
    permission: PERMISSIONS.INVENTORY_VIEW,
  },
  {
    title: 'Sales overview',
    description: 'Understand your business sales.',
    icon: TrendingUp,
    prompt: 'Show me my business sales overview.',
    permission: PERMISSIONS.REPORTS_VIEW,
  },
  {
    title: 'Manage orders',
    description: 'Review recent customer orders.',
    icon: ShoppingCart,
    prompt: 'Show me the latest customer orders.',
    permission: PERMISSIONS.ORDERS_VIEW,
  },
  {
    title: 'Business report',
    description: 'Get a business performance report.',
    icon: BarChart3,
    prompt: 'Generate a business performance report.',
    permission: PERMISSIONS.REPORTS_VIEW,
  },
]

const MarkdownContent = ({ content }: { content: string }) => (
  <div className="min-w-0 space-y-3 break-words text-sm leading-7 text-slate-200">

    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h1: ({ children }) => (
          <h1 className="mt-4 text-xl font-bold text-white">
            {children}
          </h1>
        ),

        h2: ({ children }) => (
          <h2 className="mt-4 text-lg font-bold text-white">
            {children}
          </h2>
        ),

        h3: ({ children }) => (
          <h3 className="mt-3 text-base font-semibold text-white">
            {children}
          </h3>
        ),

        p: ({ children }) => (
          <p className="leading-7 text-slate-300">
            {children}
          </p>
        ),

        strong: ({ children }) => (
          <strong className="font-semibold text-white">
            {children}
          </strong>
        ),

        ul: ({ children }) => (
          <ul className="ml-5 list-disc space-y-2 text-slate-300">
            {children}
          </ul>
        ),

        ol: ({ children }) => (
          <ol className="ml-5 list-decimal space-y-2 text-slate-300">
            {children}
          </ol>
        ),

        li: ({ children }) => (
          <li className="pl-1">{children}</li>
        ),

        blockquote: ({ children }) => (
          <blockquote className="border-l-2 border-violet-500 bg-violet-500/5 py-2 pl-4 text-slate-300">
            {children}
          </blockquote>
        ),

        table: ({ children }) => (
          <div className="my-4 w-full max-w-full overflow-hidden rounded-xl border border-slate-700">
            <table className="w-full table-fixed border-collapse text-left text-xs sm:text-sm">
              {children}
            </table>
          </div>
        ),

        thead: ({ children }) => (
          <thead className="bg-slate-800 text-slate-200">
            {children}
          </thead>
        ),

        tbody: ({ children }) => (
          <tbody className="divide-y divide-slate-800">
            {children}
          </tbody>
        ),

        tr: ({ children }) => (
          <tr className="transition hover:bg-slate-800/50">
            {children}
          </tr>
        ),

        th: ({ children }) => (
          <th className="break-words whitespace-normal px-2 py-3 font-semibold sm:px-3">
            {children}
          </th>
        ),

        td: ({ children }) => (
          <td className="break-words whitespace-normal px-2 py-3 text-slate-300 sm:px-3">
            {children}
          </td>
        ),

        code: ({ children }) => (
          <code className="rounded-md bg-slate-800 px-1.5 py-1 text-violet-300">
            {children}
          </code>
        ),

        hr: () => (
          <hr className="border-slate-700" />
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  </div>
)

function AssistantPage() {
  const { hasPermission } = usePermissions()
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const visibleSuggestions = suggestions.filter((suggestion) =>
    hasPermission(suggestion.permission)
  )

  const handleSend = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()

    const trimmedMessage = message.trim()

    if (!trimmedMessage || loading) return

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: trimmedMessage,
    }

    setMessages((previous) => [...previous, userMessage])
    setMessage('')
    setError('')
    setLoading(true)

    try {
      const response = await sendAIMessage(trimmedMessage)

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: response,
      }

      setMessages((previous) => [...previous, assistantMessage])
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          'Unable to contact Shalora AI. Please try again.'
        )
      )
    } finally {
      setLoading(false)
    }
  }

  const startNewConversation = () => {
    if (loading) return

    setMessages([])
    setMessage('')
    setError('')
  }

  const handleSuggestion = (prompt: string) => {
    setMessage(prompt)
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-5xl flex-col">

      {/* Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-violet-600/15 p-3">
            <Bot size={27} className="text-violet-400" />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              AI Assistant
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Your intelligent business operations assistant.
            </p>
          </div>
        </div>

        <button
          onClick={startNewConversation}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
        >
          <Plus size={17} />
          New conversation
        </button>
      </div>

      {/* AI Status */}
      <div className="mb-6 flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
        <ShieldCheck size={20} className="shrink-0 text-emerald-400" />

        <div>
          <p className="text-sm font-medium text-emerald-300">
            AI assistant connected
          </p>
          <p className="mt-1 text-xs text-slate-400">
            AI tool access is limited by your role and permissions.
          </p>
        </div>
      </div>

      {/* Conversation */}
      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950">

        {/* Conversation Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-600/15">
              <Sparkles size={20} className="text-violet-400" />
            </div>

            <div>
              <h2 className="text-sm font-semibold text-white">
                Shalora AI
              </h2>
              <p className="text-xs text-slate-500">
                Powered by Groq
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-emerald-400">
            <CheckCircle2 size={16} />
            Connected
          </div>
        </div>

        {/* Messages */}
        <div className="flex min-h-[400px] flex-1 flex-col gap-6 overflow-y-auto p-5">

          {messages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">

              <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 shadow-lg shadow-violet-900/30">
                <Bot size={34} className="text-white" />
              </div>

              <h2 className="text-2xl font-bold text-white">
                How can I help your business?
              </h2>

              <p className="mt-3 max-w-lg text-sm leading-6 text-slate-400">
                Ask questions about the business data your role is permitted to access.
              </p>

              {visibleSuggestions.length > 0 && (
                <div className="mt-10 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
                  {visibleSuggestions.map((suggestion) => {
                    const Icon = suggestion.icon

                    return (
                      <button
                        key={suggestion.title}
                        onClick={() => handleSuggestion(suggestion.prompt)}
                        className="group flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition hover:border-violet-500/50 hover:bg-slate-900"
                      >
                        <div className="rounded-lg bg-violet-500/10 p-2">
                          <Icon size={20} className="text-violet-400" />
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-white group-hover:text-violet-300">
                            {suggestion.title}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-slate-400">
                            {suggestion.description}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            messages.map((chatMessage) => (
              <div
                key={chatMessage.id}
                className={`flex gap-3 ${
                  chatMessage.role === 'user'
                    ? 'justify-end'
                    : 'justify-start'
                }`}
              >
                {chatMessage.role === 'assistant' && (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600/15">
                    <Bot size={19} className="text-violet-400" />
                  </div>
                )}

                <div
                  className={`min-w-0 max-w-[90%] overflow-hidden rounded-2xl px-4 py-3 sm:max-w-[85%] ${
                    chatMessage.role === 'user'
                      ? 'bg-violet-600 text-white'
                      : 'border border-slate-800 bg-slate-900'
                  }`}
                >
                  {chatMessage.role === 'user' ? (
                    <p className="whitespace-pre-wrap text-sm leading-6">
                      {chatMessage.content}
                    </p>
                  ) : (
                    <MarkdownContent content={chatMessage.content} />
                  )}
                </div>

                {chatMessage.role === 'user' && (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800">
                    <User size={18} className="text-slate-300" />
                  </div>
                )}
              </div>
            ))
          )}

          {/* Loading */}
          {loading && (
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-600/15">
                <Bot size={19} className="text-violet-400" />
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-3">
                <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:150ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:300ms]" />
                <span className="ml-2 text-sm text-slate-400">
                  Shalora AI is thinking...
                </span>
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
              <AlertCircle size={18} className="shrink-0" />
              {error}
            </div>
          )}
        </div>

        {/* Message Composer */}
        <div className="border-t border-slate-800 p-4 sm:p-5">
          <form
            onSubmit={(event) => void handleSend(event)}
            className="rounded-xl border border-slate-700 bg-slate-900 p-3 focus-within:border-violet-500"
          >
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void handleSend()
                }
              }}
              placeholder="Ask Shalora AI anything about your business..."
              rows={2}
              disabled={loading}
              className="w-full resize-none bg-transparent text-sm text-white outline-none placeholder:text-slate-500 disabled:opacity-50"
            />

            <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <MessageSquare size={15} />
                Natural language instructions
              </div>

              <button
                type="submit"
                disabled={!message.trim() || loading}
                className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? 'Sending...' : 'Send'}
                <Send size={15} />
              </button>
            </div>
          </form>

          <p className="mt-3 text-center text-xs text-slate-500">
            Shalora AI will verify business operations before reporting success.
          </p>
        </div>
      </div>
    </div>
  )
}

export default AssistantPage

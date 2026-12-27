
import { useState } from 'react'
import {
  Bot,
  Send,
  Sparkles,
  Package,
  TrendingUp,
  ShoppingCart,
  BarChart3,
  ShieldCheck,
  Clock,
  Plus,
  MessageSquare,
} from 'lucide-react'

const suggestions = [
  {
    title: 'Check low stock',
    description: 'Find products that need restocking.',
    icon: Package,
    prompt: 'Show me all products with low stock.',
  },
  {
    title: 'Sales overview',
    description: 'Understand your business sales.',
    icon: TrendingUp,
    prompt: 'Show me today’s sales overview.',
  },
  {
    title: 'Manage orders',
    description: 'Review your recent customer orders.',
    icon: ShoppingCart,
    prompt: 'Show me the latest customer orders.',
  },
  {
    title: 'Business report',
    description: 'Get a business performance report.',
    icon: BarChart3,
    prompt: 'Generate a business performance report.',
  },
]

function AssistantPage() {
  const [message, setMessage] = useState('')

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-5xl flex-col">

      {/* Page Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

        <div>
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
        </div>

        <button
          onClick={() => setMessage('')}
          className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800"
        >
          <Plus size={17} />
          New conversation
        </button>

      </div>

      {/* AI Status */}
      <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
        <Clock size={20} className="shrink-0 text-amber-400" />

        <div>
          <p className="text-sm font-medium text-amber-300">
            AI engine not connected yet
          </p>

          <p className="mt-1 text-xs text-slate-400">
            The assistant interface is ready. AI execution will be
            enabled after backend integration.
          </p>
        </div>
      </div>

      {/* Main Assistant Area */}
      <div className="flex flex-1 flex-col rounded-2xl border border-slate-800 bg-slate-950">

        {/* Conversation Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-600/15">
              <Sparkles size={20} className="text-violet-400" />
            </div>

            <div>
              <h2 className="text-sm font-semibold text-white">
                BusinessPilot AI
              </h2>

              <p className="text-xs text-slate-500">
                Business operations assistant
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck size={16} />
            Secure workspace
          </div>

        </div>

        {/* Welcome Content */}
        <div className="flex flex-1 flex-col items-center justify-center px-5 py-12 text-center">

          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 shadow-lg shadow-violet-900/30">
            <Bot size={34} className="text-white" />
          </div>

          <h2 className="text-2xl font-bold text-white">
            How can I help your business?
          </h2>

          <p className="mt-3 max-w-lg text-sm leading-6 text-slate-400">
            Ask questions, explore your business information and
            manage operations using natural language.
          </p>

          {/* Suggestion Cards */}
          <div className="mt-10 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">

            {suggestions.map((suggestion) => {
              const Icon = suggestion.icon

              return (
                <button
                  key={suggestion.title}
                  onClick={() => setMessage(suggestion.prompt)}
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

        </div>

        {/* Message Composer */}
        <div className="border-t border-slate-800 p-4 sm:p-5">

          <div className="rounded-xl border border-slate-700 bg-slate-900 p-3 focus-within:border-violet-500">

            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Ask BusinessPilot AI anything about your business..."
              rows={2}
              className="w-full resize-none bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
            />

            <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <MessageSquare size={15} />
                Natural language instructions
              </div>

              <button
                disabled
                title="Available after AI backend integration"
                className="flex cursor-not-allowed items-center gap-2 rounded-lg bg-violet-600/40 px-4 py-2 text-sm font-medium text-white/60"
              >
                Send
                <Send size={15} />
              </button>

            </div>
          </div>

          <p className="mt-3 text-center text-xs text-slate-500">
            BusinessPilot AI will verify business operations before reporting success.
          </p>

        </div>

      </div>

    </div>
  )
}

export default AssistantPage

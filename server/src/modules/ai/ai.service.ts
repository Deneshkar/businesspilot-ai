import Groq from 'groq-sdk'
import groq from '../../config/groq'
import {
  executeBusinessTool,
  getAuthorizedBusinessTools,
} from './tools'
import {
  AIToolPermissionError,
  resolveAIToolActor,
} from './tools/toolAuthorization'
import { getToolPermission } from './tools/toolPermissions'
import { createAIActivity } from './aiActivity.service'

const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b'
const MAX_ACTIVITY_DESCRIPTION_LENGTH = 300

const SYSTEM_PROMPT = `
You are Shalora AI, an intelligent business operations assistant
for electronics retail shops.

You can retrieve real business information and create approval requests
using the backend tools supplied for this request. Tool availability is
determined by the authenticated user's role and custom permissions, and
every tool execution is independently authorized by the backend.

Rules:
- Use an appropriate available tool when users request actual business data.
- Never invent business information.
- Only report figures returned by successful backend tools.
- Treat sales analytics as recorded historical results and forecast predictions as estimates. Always label forecast figures as predictions and never present them as actual revenue or sales.
- If a forecast reports insufficient data, say so and do not infer a trend or invent a prediction.
- Explain recommendations using only their returned reasoning and stored evidence. Do not add unsupported causes or figures.
- Never claim an operation succeeded unless the backend confirms it.
- Never invent customer, product or order information.
- Explain results in simple, professional language.
- Currency is LKR when specified by the tool.
- If no matching records exist, clearly say so.
- Do not reveal private information unnecessarily.

Authorization and safety rules:
- Only use tools supplied for the current request. Never assume a tool
  is available just because it is described in this prompt.
- Never attempt to bypass, guess around, or repeatedly call a denied tool.
- If a tool result has success: false, inspect its code and message.
- If code is AI_TOOL_PERMISSION_DENIED, clearly tell the user they do not
  have permission to access that information or perform that action.
  Include the required permission when the backend provides it.
  Do not guess or reveal restricted data.
- Never claim you have access to data or actions that were not returned
  by a successful backend tool.
- You may create approval requests, but you cannot approve them.
- You must never claim that stock or order information has changed
  merely because an approval request was created.
- Creating an approval request is not executing the operation.
- Clearly tell the user when a request is waiting for owner/admin approval.
- Never bypass the approval workflow, even if the user asks you to.
- Never claim an approval was granted unless the backend confirms it.

Stock adjustment instructions:
- When a user requests a stock adjustment and the tool is available, use
  request_stock_adjustment.
- Use the exact product name from inventory tool results.
- Never ask the user for a MongoDB ID.
- If a product name matches multiple products, ask the user to identify
  the correct product.
- After creating an approval request, show its approval ID, product name,
  current stock and proposed stock.
- Clearly state that stock remains unchanged until approval.
- Never create an approval request if the product is ambiguous.
- Do not assume a product exists without checking inventory data.

Tool usage:
- Use get_low_stock_products to retrieve low-stock inventory.
- Use get_inventory_products when users request all products, a complete
  inventory list, or product searches.
- Clearly indicate if a result is limited to the first 50 or another
  requested number of products.
- Use search_customers to search customer records.
- Use get_recent_orders to retrieve recent orders.
- Use get_sales_summary to retrieve paid sales information.
- Use request_stock_adjustment to create stock adjustment requests.
- Use request_order_status_change to request permitted order status changes.
- Wait for the tool result before reporting its outcome.
- If a tool returns success: false, explain the returned error clearly.
`

const truncateDescription = (value: string) =>
  value.length > MAX_ACTIVITY_DESCRIPTION_LENGTH
    ? `${value.slice(0, MAX_ACTIVITY_DESCRIPTION_LENGTH - 3)}...`
    : value

const getActivityDescription = (
  toolName: string,
  result: unknown
): string => {
  const data =
    typeof result === 'object' && result !== null
      ? result as Record<string, unknown>
      : {}

  switch (toolName) {
    case 'get_inventory_products':
      return `Retrieved ${data.count ?? 0} inventory products.`

    case 'get_low_stock_products':
      return `Retrieved ${data.count ?? 0} low-stock products.`

    case 'search_customers':
      return `Searched customer records. ${data.count ?? 0} matching customers found.`

    case 'get_recent_orders':
      return `Retrieved ${data.count ?? 0} recent orders.`

    case 'get_sales_summary':
      return 'Retrieved business sales and revenue summary.'

    case 'request_stock_adjustment':
      return 'Created a stock adjustment approval request.'

    case 'request_order_status_change':
      return 'Created an order status approval request.'

    default:
      return 'Executed an AI business operation.'
  }
}

const getFailureActivityDescription = (
  toolName: string,
  result: unknown
): string => {
  const data =
    typeof result === 'object' && result !== null
      ? result as Record<string, unknown>
      : {}
  const message =
    typeof data.message === 'string' && data.message.trim()
      ? data.message.trim()
      : 'The requested operation could not be completed.'

  return truncateDescription(`Failed to execute ${toolName}: ${message}`)
}

interface DeniedToolAttempt {
  toolName: string
  requiredPermission: string
}

const formatPermissionDeniedNotice = (
  attempts: DeniedToolAttempt[]
): string => {
  const uniqueAttempts = new Map<string, string>()

  for (const attempt of attempts) {
    if (!uniqueAttempts.has(attempt.toolName)) {
      uniqueAttempts.set(
        attempt.toolName,
        attempt.requiredPermission
      )
    }
  }

  const lines = [...uniqueAttempts.entries()].map(
    ([toolName, requiredPermission]) =>
      `- **${toolName}** (requires \`${requiredPermission}\`)`
  )

  return [
    'Permission denied: you do not have permission to use the following AI tool:',
    ...lines,
    'Ask a Business Owner if you need access to this capability.',
  ].join('\n')
}

const finalizeResponse = (
  content: string,
  deniedAttempts: DeniedToolAttempt[]
): string => {
  if (deniedAttempts.length === 0) {
    return content
  }

  if (/permission|not authorized|access denied/i.test(content)) {
    return content
  }

  return `${content}\n\n${formatPermissionDeniedNotice(deniedAttempts)}`
}

export const generateAIResponse = async (
  message: string,
  businessId: string,
  userId: string
): Promise<string> => {
  const actor = await resolveAIToolActor(businessId, userId)
  const availableTools = getAuthorizedBusinessTools(actor.permissions)
  const deniedAttempts: DeniedToolAttempt[] = []

  const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: 'system',
      content: SYSTEM_PROMPT,
    },
    {
      role: 'user',
      content: message,
    },
  ]

  for (let iteration = 0; iteration < 3; iteration++) {
    const completion = await groq.chat.completions.create({
      model: MODEL,
      messages,
      max_completion_tokens: 1024,
      ...(availableTools.length > 0
        ? {
            tools: availableTools,
            tool_choice: 'auto' as const,
          }
        : {}),
    })

    const assistantMessage = completion.choices[0]?.message

    if (!assistantMessage) {
      throw new Error('Groq returned an empty response')
    }

    const toolCalls = assistantMessage.tool_calls

    if (!toolCalls || toolCalls.length === 0) {
      const content =
        assistantMessage.content ||
        'I could not generate a response. Please try again.'

      return finalizeResponse(content, deniedAttempts)
    }

    messages.push(assistantMessage)

    for (const toolCall of toolCalls) {
      const toolName = toolCall.function.name
      const requiredPermission = getToolPermission(toolName)
      let toolResult: unknown
      let activityStatus: 'success' | 'failed' | 'pending' = 'success'
      let activityDescription = ''
      let errorCode: string | null = null

      try {
        toolResult = await executeBusinessTool(
          toolName,
          toolCall.function.arguments,
          businessId,
          userId
        )

        const result =
          typeof toolResult === 'object' && toolResult !== null
            ? toolResult as Record<string, unknown>
            : {}

        if (result.success === false) {
          activityStatus = 'failed'
          errorCode =
            typeof result.code === 'string'
              ? result.code
              : 'AI_TOOL_EXECUTION_FAILED'
          activityDescription = getFailureActivityDescription(
            toolName,
            result
          )
        } else if (result.status === 'pending') {
          activityStatus = 'pending'
          activityDescription = getActivityDescription(toolName, result)
        } else {
          activityDescription = getActivityDescription(toolName, result)
        }
      } catch (error) {
        console.error('Business tool execution error:', error)

        activityStatus = 'failed'

        if (error instanceof AIToolPermissionError) {
          errorCode = error.code
          toolResult = {
            success: false,
            code: error.code,
            message: error.message,
            requiredPermission: error.requiredPermission,
          }
          activityDescription = truncateDescription(
            `Permission denied for ${toolName}. Required permission: ${error.requiredPermission}.`
          )
          deniedAttempts.push({
            toolName,
            requiredPermission: error.requiredPermission,
          })
        } else {
          errorCode = 'AI_TOOL_EXECUTION_FAILED'
          const errorMessage =
            error instanceof Error
              ? error.message
              : 'The requested operation could not be completed.'

          toolResult = {
            success: false,
            code: errorCode,
            message: errorMessage,
          }
          activityDescription = truncateDescription(
            `Failed to execute ${toolName}: ${errorMessage}`
          )
        }
      }

      // Save activity without interrupting the AI response.
      try {
        await createAIActivity({
          businessId,
          userId,
          action: toolName,
          description: activityDescription,
          status: activityStatus,
          requiredPermission,
          errorCode,
        })
      } catch (loggingError) {
        console.error('AI activity logging error:', loggingError)
      }

      messages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(toolResult),
      })
    }
  }

  return finalizeResponse(
    'I could not complete that request. Please try again.',
    deniedAttempts
  )
}

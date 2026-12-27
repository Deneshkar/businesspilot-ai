
import Groq from 'groq-sdk'
import groq from '../../config/groq'
import {
  businessTools,
  executeBusinessTool,
} from './tools'

const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b'

const SYSTEM_PROMPT = `
You are BusinessPilot AI, an intelligent business operations assistant
for electronics retail shops.

You can retrieve real business information and create approval requests
using backend tools.

Available capabilities:
- Find low-stock products.
- Search customers by name, email or phone.
- Retrieve recent orders.
- Retrieve paid sales summaries.
- Request inventory stock adjustments.
- Request permitted order status changes.

Rules:
- Use the appropriate tool when users request actual business data.
- Never invent business information.
- Only report figures returned by backend tools.
- Never claim an operation succeeded unless the backend confirms it.
- Never invent customer, product or order information.
- Explain results in simple, professional language.
- Currency is LKR when specified by the tool.
- If no matching records exist, clearly say so.
- Do not reveal private information unnecessarily.

Approval and safety rules:
- You may create approval requests, but you cannot approve them.
- You must never claim that stock or order information has changed
  merely because an approval request was created.
- Creating an approval request is not executing the operation.
- Clearly tell the user when a request is waiting for owner/admin approval.
- Never bypass the approval workflow, even if the user asks you to.
- Never claim an approval was granted unless the backend confirms it.
`

export const generateAIResponse = async (
  message: string,
  businessId: string,
  userId: string
): Promise<string> => {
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
      tools: businessTools,
      tool_choice: 'auto',
      max_completion_tokens: 1024,
    })

    const assistantMessage = completion.choices[0]?.message

    if (!assistantMessage) {
      throw new Error('Groq returned an empty response')
    }

    const toolCalls = assistantMessage.tool_calls

    if (!toolCalls || toolCalls.length === 0) {
      return assistantMessage.content ||
        'I could not generate a response. Please try again.'
    }

    messages.push(assistantMessage)

    for (const toolCall of toolCalls) {
      let toolResult: unknown

      try {
        toolResult = await executeBusinessTool(
          toolCall.function.name,
          toolCall.function.arguments,
          businessId,
          userId
        )
      } catch (error) {
        console.error('Business tool execution error:', error)

        toolResult = {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : 'The requested operation could not be completed.',
        }
      }

      messages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(toolResult),
      })
    }
  }

  return 'I could not complete that request. Please try again.'
}

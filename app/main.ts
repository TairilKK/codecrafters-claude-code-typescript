import OpenAI from "openai";
import type { ChatCompletion, ChatCompletionTool } from "openai/resources";
import type { ChatCompletionMessageParam } from "openai/resources.js";

function getReadTool(): ChatCompletionTool {
	return {
		type: "function",
		function: {
			name: "Read",
			description: "Read and return the contents of a file",
			parameters: {
				type: "object",
				properties: {
					file_path: {
						type: "string",
						description: "The path to the file to read",
					}
				},
				required: ["file_path"]
			}
		}
	}
}

function getWriteTool(): ChatCompletionTool {
	return {
		type: "function",
		function: {
			name: "Write",
			description: "Write content to a file",
			parameters: {
				type: "object",
				required: ["file_path", "content"],
				properties: {
					file_path: {
						type: "string",
						description: "The path of the file to write to"
					},
					content: {
						type: "string",
						description: "The content to write to the file"
					}
				}
			}
		}
	}
}

function getTools(): ChatCompletionTool[] {
	return [getReadTool(), getWriteTool()]
}

async function main() {
	const [, , flag, prompt] = process.argv;
	const apiKey = process.env.OPENROUTER_API_KEY;
	const baseURL =
		process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

	if (!apiKey) {
		throw new Error("OPENROUTER_API_KEY is not set");
	}
	if (flag !== "-p" || !prompt) {
		throw new Error("error: -p flag is required");
	}

	const client = new OpenAI({
		apiKey: apiKey,
		baseURL: baseURL,
	});

	const messages: ChatCompletionMessageParam[] = [{ role: "user", content: prompt }]

	while (true) {
		const response = await client.chat.completions.create({
			model: "anthropic/claude-haiku-4.5",
			messages: messages,
			tools: getTools()
		});
		const shouldStop = await handleResponse(response, messages)
		if (shouldStop === true) {
			break
		}
	}
}

async function handleResponse(response: ChatCompletion, messages: ChatCompletionMessageParam[]): Promise<boolean> {
	if (!response.choices || response.choices.length === 0) {
		throw new Error("no choices in response");
	}

	const tool_calls = response.choices[0].message.tool_calls
	if (!tool_calls || tool_calls.length === 0) {
		console.log(response.choices[0].message.content)
		return true;
	}

	const assistantMessage = response.choices[0].message;
	messages.push({
		role: "assistant",
		content: assistantMessage.content,
		tool_calls: assistantMessage.tool_calls,
	});

	for (const tool_call of tool_calls) {
		const func = 'function' in tool_call ? tool_call.function : null;
		if (!func) {
			console.log(response.choices[0].message.content)
			return true;
		}

		if (func.name === "Read") {
			const file_path = JSON.parse(func.arguments).file_path
			const content = await Bun.file(file_path).text()

			messages.push({
				role: "tool",
				tool_call_id: tool_call.id,
				content: content,
			})

		}
		else if (func.name === "Write") {
			const file_path = JSON.parse(func.arguments).file_path
			const content = JSON.parse(func.arguments).content
			await Bun.file(file_path).write(content)

			messages.push({
				role: "tool",
				tool_call_id: tool_call.id,
				content: content,
			})

		}
	}

	return false
}

main();

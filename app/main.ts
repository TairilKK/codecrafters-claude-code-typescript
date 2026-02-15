import OpenAI from "openai";
import type { ChatCompletionTool } from "openai/resources";

function getReadTool(): ChatCompletionTool {
	return {
		type: "function",
		function: {
			name: "Read",
			description: "Read and return the contents of a file",
			parameters: {
				type: "object",
				propeties: {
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

	const response = await client.chat.completions.create({
		model: "anthropic/claude-haiku-4.5",
		messages: [{ role: "user", content: prompt }],
		tools: [getReadTool()]
	});

	if (!response.choices || response.choices.length === 0) {
		throw new Error("no choices in response");
	}

	const tool_calls = response.choices[0].message.tool_calls;
	if (!tool_calls || tool_calls.length === 0) {
		console.log(response.choices[0].message.content);
		return
	}

	const func = tool_calls[0].function;
	if (!func) {
		console.log(response.choices[0].message.content);
		return
	}

	const file_path = JSON.parse(func.arguments).file_path

	Bun.file(file_path).text().then(content => {
		console.log(content)
	}).catch(_ => {
		console.log(response.choices[0].message.content);
	})

}

main();

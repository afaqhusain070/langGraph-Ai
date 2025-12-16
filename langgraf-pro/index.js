import dotenv from "dotenv";
dotenv.config();

import readlineSync from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import {
  END,
  MessagesAnnotation,
  START,
  StateGraph,
} from "@langchain/langgraph";
import { ChatGroq } from "@langchain/groq";
import { HumanMessage, ToolMessage } from "@langchain/core/messages";
import { trimMessages } from "@langchain/core/messages";
import { MemorySaver } from "@langchain/langgraph";
import axios from "axios";

// Weather Tool (without zod)
const getWeatherTool = {
  name: "get_weather",
  description: "Get current weather for a location (city or country)",
  parameters: {
    type: "object",
    properties: {
      location: {
        type: "string",
        description: "City or country name, e.g., Pakistan, Moscow, London",
      },
    },
    required: ["location"],
  },
  execute: async (args) => {
    try {
      const { location } = args;
      const geoRes = await axios.get(
        `https://geocoding-api.open-meteo.com/v1/search?name=${location}&count=1`
      );

      if (!geoRes.data.results || geoRes.data.results.length === 0) {
        return `Could not find location: ${location}`;
      }

      const { latitude, longitude, name, country } = geoRes.data.results[0];
      const weatherRes = await axios.get(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`
      );

      const current = weatherRes.data.current;
      return `Weather in ${name}, ${country}:\n- Temperature: ${current.temperature_2m}°C\n- Wind Speed: ${current.wind_speed_10m} km/h`;
    } catch (error) {
      return `Error fetching weather: ${error.message}`;
    }
  },
};

// News Tool (without zod)
const getNewsTool = {
  name: "get_news",
  description: "Get current news headlines for a topic",
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description:
          "News topic or keywords, e.g., technology, Pakistan, sports",
      },
    },
    required: ["query"],
  },
  execute: async (args) => {
    try {
      const { query } = args;
      const newsRes = await axios.get(
        `https://newsapi.org/v2/everything?q=${query}&sortBy=publishedAt&language=en&pageSize=3`,
        {
          headers: {
            "X-API-Key": process.env.NEWS_API_KEY || "demo",
          },
        }
      );

      if (!newsRes.data.articles || newsRes.data.articles.length === 0) {
        return `No news found for: ${query}`;
      }

      return newsRes.data.articles
        .map(
          (article, i) =>
            `${i + 1}. "${article.title}"\n   Source: ${article.source.name}`
        )
        .join("\n\n");
    } catch (error) {
      return `Error fetching news: ${error.message}`;
    }
  },
};

// Create model
const model = new ChatGroq({
  model: "llama-3.3-70b-versatile",
  temperature: 0,
  apiKey: process.env.GROQ_API_KEY,
});

// Bind tools (convert to LangChain format)
const tools = [getWeatherTool, getNewsTool];

// Convert tools to LangChain format
const langchainTools = tools.map((tool) => ({
  type: "function",
  function: {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  },
}));

const modelWithTools = model.bindTools(langchainTools);

// Tool executor
async function executeTool(toolName, toolInput) {
  const tool = tools.find((t) => t.name === toolName);
  if (tool && tool.execute) {
    return await tool.execute(toolInput);
  }
  return "Unknown tool";
}

// Call model with tool support and memory
async function callModel(state) {
  // Pass messages directly without trimming
  const response = await modelWithTools.invoke(state.messages);

  // Check if model wants to call a tool
  if (response.tool_calls && response.tool_calls.length > 0) {
    const toolCall = response.tool_calls[0];
    const toolResult = await executeTool(toolCall.name, toolCall.args);

    // Return both the model response and tool result
    return {
      messages: [
        response,
        new ToolMessage({
          content: toolResult,
          tool_call_id: toolCall.id,
        }),
      ],
    };
  }

  return { messages: [response] };
}

// Create checkpointer for memory persistence
const checkpointer = new MemorySaver();

// Build graph with MessagesAnnotation
const workflow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callModel)
  .addEdge(START, "agent")
  .addEdge("agent", END)
  .compile({ checkpointer });

async function getUserInput() {
  const rl = readlineSync.createInterface({ input, output });

  console.log("Chat with AI (supports weather and news). Type /bye to exit.\n");

  // Use thread ID to maintain memory across conversations
  const threadId = "user-1";
  const config = { configurable: { thread_id: threadId } };

  while (true) {
    const userInput = await rl.question("you: ");
    if (userInput === "/bye") break;

    try {
      const result = await workflow.invoke(
        { messages: [new HumanMessage(userInput)] },
        config // Pass config with thread_id for persistent memory
      );

      const lastMessage = result.messages[result.messages.length - 1];
      console.log("AI:", lastMessage.content);
    } catch (error) {
      console.error("Error:", error.message);
    }
  }

  rl.close();
}

getUserInput().catch(console.error);

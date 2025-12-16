import { END, MessagesAnnotation, START, StateGraph } from '@langchain/langgraph';
import { ToolMessage } from '@langchain/core/messages';
import { MemorySaver } from '@langchain/langgraph';
import model from '../config/model.js';

let tools = [];

// Tool executor
async function executeTool(toolName, toolInput) {
  const tool = tools.find(t => t.name === toolName);
  if (tool && tool.execute) {
    return await tool.execute(toolInput);
  }
  return 'Unknown tool';
}

// Call model with tool support and memory
async function callModel(state) {
  const response = await model.bindTools(
    tools.map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }))
  ).invoke(state.messages);
  
  // Check if model wants to call a tool
  if (response.tool_calls && response.tool_calls.length > 0) {
    const toolCall = response.tool_calls[0];
    const toolResult = await executeTool(toolCall.name, toolCall.args);
    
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
  .addNode('agent', callModel)
  .addEdge(START, 'agent')
  .addEdge('agent', END)
  .compile({ checkpointer });

export { workflow, checkpointer };
export function setTools(newTools) {
  tools = newTools;
}
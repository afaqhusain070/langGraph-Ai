import axios from "axios";

const getNewsTool = {
  name: "get_news",
  description: "Get current news headlines for a topic",
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "News topic or keywords, e.g., technology, Pakistan, sports",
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
        },
      );

      if (!newsRes.data.articles || newsRes.data.articles.length === 0) {
        return `No news found for: ${query}`;
      }

      return newsRes.data.articles
        .map((article, i) => `${i + 1}."${article.title}"\n   Source: ${article.source.name}`)
        .join("\n\n");
    } catch (error) {
      return `Error fetching news: ${error.message}`;
    }
  },
};

export default getNewsTool;

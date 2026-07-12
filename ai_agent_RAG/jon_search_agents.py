from langchain.agents import create_agent
from langchain_tavily import TavilySearch
from ai_agent_RAG.llmManager import llm1_structured, llm2_structured, llm2, llm1
from ai_agent_RAG.prompt_templates import jobs_agent_system_prompt
from langchain_core.tools import tool

tavily_search = TavilySearch(
        max_results=5,                           
        search_depth="advanced",             
        topic="general",                    
        include_domains=[
            "linkedin.com",
            "indeed.com",
            "glassdoor.com",
            "ziprecruiter.com"
        ],
        exclude_domains=["wikipedia.org"]
    )
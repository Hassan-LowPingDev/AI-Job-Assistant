from dotenv import load_dotenv
from langchain_mistralai import ChatMistralAI
from langchain_google_genai import ChatGoogleGenerativeAI
from ai_agent_RAG.Data_Structure_Schema import UserProfileStructure, JobsSearchQueriesStructure, OptimizedResumeStructure
load_dotenv()

llm1 = ChatMistralAI(model="mistral-small-latest")
llm2 = ChatGoogleGenerativeAI(model="gemini-2.5-flash")

llm1_profile_data_structured = ChatMistralAI(model="mistral-small-latest").with_structured_output(UserProfileStructure)
llm2_profile_data_structured = ChatGoogleGenerativeAI(model="gemini-2.5-flash").with_structured_output(UserProfileStructure)

llm1_jobs_queries_structured = ChatMistralAI(model="mistral-small-latest").with_structured_output(JobsSearchQueriesStructure)
llm2_jobs_queries_structured = ChatGoogleGenerativeAI(model="gemini-2.5-flash").with_structured_output(JobsSearchQueriesStructure)

llm1_optimized_resume_structured = ChatMistralAI(model="mistral-small-latest").with_structured_output(OptimizedResumeStructure)
llm2_optimized_resume_structured = ChatGoogleGenerativeAI(model="gemini-2.5-flash").with_structured_output(OptimizedResumeStructure)
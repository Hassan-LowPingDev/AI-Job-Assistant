from django.shortcuts import render, redirect
from langchain_chroma import Chroma
from langchain_community.document_loaders import PyPDFLoader, TextLoader, Docx2txtLoader
from langchain_tavily import TavilySearch
from django.http import HttpResponse
from langchain_core.documents import Document
from django.core.files.storage import default_storage
from django.http import JsonResponse, FileResponse
from dotenv import load_dotenv
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from ai_agent_RAG.llmManager import llm1, llm2, llm1_jobs_queries_structured, llm1_profile_data_structured, llm2_jobs_queries_structured, llm2_profile_data_structured, llm1_optimized_resume_structured, llm2_optimized_resume_structured
from ai_agent_RAG.splitter import splitter
from ai_agent_RAG.embedding import embeddings
from ai_agent_RAG.prompt_templates import profile_extraction_prompt, job_search_queries_prompt, resume_optimization_prompt, system_prompt_for_saving_profile_data
from ai_agent_RAG.Data_Structure_Schema import JobsSearchQueriesStructure
from ai_agent_RAG.resume_generater import generate_resume_pdf
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, ToolMessage
import os
load_dotenv()


messages = {}
MAX_HISTORY = 20


vector_store = Chroma(
        embedding_function=embeddings,
        persist_directory="./chroma_db")


tavily_job_search = TavilySearch(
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


def homePage(request):
    return render(request, 'index.html')



class UploadDocumentAPI(APIView):
    def post(self, request, *args, **kwargs):
        document_data = []
        document = request.FILES.get('document')
        user_intro = request.POST.get('user_intro')

        if not request.session.session_key:
            request.session.create()
        session_id = request.session.session_key

        if document:
            document_path = default_storage.save(
                f"uploads/{document.name}",
                document
            )
            absolute_path = default_storage.path(document_path)
            extension = document.name.split('.')[-1].lower()
            if extension == 'pdf':
                loader = PyPDFLoader(absolute_path)
            elif extension == 'txt':
                loader = TextLoader(absolute_path)
            elif extension == 'docx':
                loader = Docx2txtLoader(absolute_path)
            else:
                return Response(
                    {"error":"Unsupported file format"},
                    status=400)

            data = loader.load()
            document_data.extend(data)
            os.remove(absolute_path)

        if user_intro:
            data = [Document(
                page_content=user_intro,
                metadata={
                    "source": "user_intro"
                })]
            document_data.extend(data)
        
        if not document and not user_intro:
            return Response(
                {"error":"Upload a document or provide an introduction."},
                status=400
            )

        splitted_data = splitter.split_documents(document_data)
        for doc in splitted_data:
                doc.metadata["session_id"] = session_id
        vector_store.add_documents(splitted_data)
        context = "\n\n".join(
            doc.page_content
            for doc in splitted_data
        )
        profile_prompt = profile_extraction_prompt.format_messages(context=context)
        try:
            response = llm1_profile_data_structured.invoke(profile_prompt)
        except Exception as e:
            error = str(e).lower()
            if ("quota" in error
                or "429" in error
                or "rate limit" in error
                or "resource exhausted" in error):
                response = llm2_profile_data_structured.invoke(profile_prompt)
            else:
                raise
        messages[session_id] = [SystemMessage(content=
                                              system_prompt_for_saving_profile_data.format(
                                                  profile_structured_data=response.model_dump()
                                                  )
                                                  )]
        return Response(response.model_dump(), status=status.HTTP_200_OK)
    
class GetJobsAPI(APIView):
    def post(self, request, *args, **kwargs):
        profile_structured_data = request.data.get('profile_structured_data')
        job_search_prompt = job_search_queries_prompt.format_messages(profile=profile_structured_data)
        try:
            queries = llm1_jobs_queries_structured.invoke(job_search_prompt)
        except Exception as e:
            error = str(e).lower()
            if ("quota" in error
                or "429" in error
                or "rate limit" in error
                or "resource exhausted" in error):
                queries = llm2_jobs_queries_structured.invoke(job_search_prompt)
            else:
                raise
        primary_jobs = tavily_job_search.invoke(queries.primary_query)
        secondary_jobs=[]
        for secondary_query in queries.secondary_queries:
            secondary_jobs.append(tavily_job_search.invoke(secondary_query))
        
        return Response({'primary_jobs':primary_jobs,
                         'secondary_jobs': secondary_jobs}, status=status.HTTP_200_OK)
    


class OptimizeResumeAPI(APIView):
    def post(self, request, *args, **kwargs):
        profile_structured_data = request.data.get('profile_structured_data')
        if not profile_structured_data:
            return Response({"error": "Profile data is required"}, status=400)
        optimized_resume_prompt = resume_optimization_prompt.format_messages(
            profile=profile_structured_data
        )
        try:
            optimized_resume_data = llm1_optimized_resume_structured.invoke(optimized_resume_prompt)
        except Exception as e:
            error = str(e).lower()
            if ("quota" in error
                or "429" in error
                or "rate limit" in error
                or "resource exhausted" in error):
                optimized_resume_data = llm2_optimized_resume_structured.invoke(optimized_resume_prompt)
            else:
                raise
        optimized_resume_path = generate_resume_pdf(optimized_resume_data.model_dump())
        pdf_file = open(optimized_resume_path, "rb")
        response = FileResponse(
            pdf_file,
            as_attachment=True,
            filename="Optimized_Resume.pdf",
            content_type="application/pdf")
        original_close = response.close

        def close():
            original_close()
            if os.path.exists(optimized_resume_path):
                os.remove(optimized_resume_path)

        response.close = close
        return response
        


class ChatBotAPI(APIView):
    def post(self, request, *args, **kwargs):
        if not request.session.session_key:
            request.session.create()
        session_id = request.session.session_key
        user_chat = request.data.get('user_chat')
        if session_id not in messages:
            return Response(
                {"error": "Please upload your resume first."},
                status=400
            )
        else:
            messages[session_id].append(HumanMessage(content=user_chat))
        try:
            ai_chat = llm1.invoke(messages[session_id])
        except Exception as e:
            error = str(e).lower()
            if ("quota" in error
                or "429" in error
                or "rate limit" in error
                or "resource exhausted" in error):
                ai_chat = llm2.invoke(messages[session_id])
            else:
                raise
        messages[session_id].append(ai_chat)
        if len(messages[session_id]) > MAX_HISTORY:
            messages[session_id] = (
                messages[session_id][:1] +
                messages[session_id][-19:]
            )
        return Response(
            {"response": ai_chat.content},
            status=status.HTTP_200_OK)
    


def clear_history(request):
    session_id = request.session.session_key
    messages.pop(session_id, None)
    return HttpResponse(status=status.HTTP_200_OK)

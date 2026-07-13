from django.contrib import admin
from django.urls import path, include
from ai_agent_RAG import views

urlpatterns = [
    path('', views.homePage, name='home-page'),
    path('upload-docs', views.UploadDocumentAPI.as_view(), name='upload-docs'),
    path('get-jobs', views.GetJobsAPI.as_view(), name='get-jobs'),
    path('optimize-resume', views.OptimizeResumeAPI.as_view(), name='optimize-resume'),
    path('chat-bot', views.ChatBotAPI.as_view(), name='chat-bot'),
]
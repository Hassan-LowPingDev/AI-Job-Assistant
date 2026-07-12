from django.contrib import admin
from django.urls import path, include
from ai_agent_RAG import views

urlpatterns = [
    path('', views.homePage, name='home-page'),
    path('upload-docs', views.UploadDocument.as_view(), name='upload-docs'),
    path('get-jobs', views.GetJobs.as_view(), name='get-jobs'),
    path('optimize-resume', views.OptimizeResume.as_view(), name='optimize-resume'),
]
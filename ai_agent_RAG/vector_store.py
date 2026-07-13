from langchain_chroma import Chroma
from ai_agent_RAG.embedding import get_embeddings
from dotenv import load_dotenv

load_dotenv()

vector_store = None

def get_vector_store():
    global vector_store

    if vector_store is None:
        vector_store = Chroma(
            embedding_function=get_embeddings(),
            persist_directory="./chroma_db"
        )

    return vector_store
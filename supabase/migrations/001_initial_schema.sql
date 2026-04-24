-- Enable pgvector for RAG (Session 4)
create extension if not exists vector;

-- Documents table (PDFs, text files, knowledge base)
create table documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  genre text,
  doc_type text, -- 'knowledge_base', 'game_analysis', 'user_upload', 'template'
  embedding vector(1536),
  metadata jsonb,
  created_at timestamptz default now()
);

-- Document chunks table (for RAG)
create table document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references documents(id) on delete cascade,
  content text not null,
  chunk_index integer not null,
  embedding vector(1536),
  created_at timestamptz default now()
);

-- Vector similarity search function
create or replace function match_chunks(
  query_embedding vector(1536),
  match_threshold float default 0.7,
  match_count int default 5,
  filter_genre text default null
)
returns table (
  id uuid,
  content text,
  document_id uuid,
  similarity float
)
language sql stable
as $$
  select
    dc.id,
    dc.content,
    dc.document_id,
    1 - (dc.embedding <=> query_embedding) as similarity
  from document_chunks dc
  join documents d on d.id = dc.document_id
  where 1 - (dc.embedding <=> query_embedding) > match_threshold
    and (filter_genre is null or d.genre = filter_genre or d.genre = 'all')
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

-- Index for fast vector search
create index on document_chunks
using ivfflat (embedding vector_cosine_ops)
with (lists = 100);

-- Storage bucket for uploaded documents
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false);

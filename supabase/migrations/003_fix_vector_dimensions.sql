-- Fix vector dimensions: voyage-3 returns 1024 dims, not 1536
alter table document_chunks
  drop column embedding,
  add column embedding vector(1024);

alter table documents
  drop column embedding,
  add column embedding vector(1024);

-- Drop and recreate the index with correct dimensions
drop index if exists document_chunks_embedding_idx;

create index on document_chunks
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- Recreate the match_chunks function with updated dimension check
create or replace function match_chunks(
  query_embedding vector(1024),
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

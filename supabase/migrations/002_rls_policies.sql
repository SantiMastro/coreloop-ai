-- Enable RLS on both tables
alter table documents enable row level security;
alter table document_chunks enable row level security;

-- Permissive policies (no auth yet — tightened in a future session)
create policy "Allow all operations on documents"
  on documents for all
  using (true)
  with check (true);

create policy "Allow all operations on document_chunks"
  on document_chunks for all
  using (true)
  with check (true);

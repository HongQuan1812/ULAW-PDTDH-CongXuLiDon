-- Văn bản có định dạng: JSON của Tiptap ({type:'doc', content:[…]}) → danh sách khối của BlockNote (soạn theo khối như Notion; RichTextDocSchema của shared).
-- Đoạn → paragraph, tiêu đề → heading (giữ cấp, tối đa 4), mục danh sách → bulletListItem / numberedListItem (đoạn đầu là chữ của khối, phần còn lại thành khối con),
-- xuống dòng cứng → "\n" trong chữ, định dạng (bold, italic, underline) → styles.
-- Văn bản nằm ở nhiều chỗ trong JSON (khối thông báo của loại đơn và bản chụp trong đơn, câu trả lời Đoạn văn, ghi chú, nội dung thư)
-- nên duyệt cả cây JSON: gặp object {type:'doc'} ở đâu thì đổi ở đó. Ngoài văn bản có định dạng, không dữ liệu nào có type 'doc'.

-- Các khúc chữ của một khối
CREATE FUNCTION pg_temp.rich_inline(nodes JSONB) RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(jsonb_agg(
    CASE
      WHEN n->>'type' = 'hardBreak' THEN jsonb_build_object('type', 'text', 'text', E'\n')
      WHEN jsonb_array_length(COALESCE(n->'marks', '[]'::jsonb)) = 0 THEN jsonb_build_object('type', 'text', 'text', COALESCE(n->>'text', ''))
      ELSE jsonb_build_object('type', 'text', 'text', COALESCE(n->>'text', ''), 'styles', (SELECT jsonb_object_agg(m->>'type', true) FROM jsonb_array_elements(n->'marks') m))
    END ORDER BY position), '[]'::jsonb)
  FROM jsonb_array_elements(COALESCE(nodes, '[]'::jsonb)) WITH ORDINALITY AS parts(n, position)
$$;

-- Một khối; khối con trống thì không ghi
CREATE FUNCTION pg_temp.rich_block(kind TEXT, props JSONB, content JSONB, children JSONB) RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('type', kind, 'content', content)
    || CASE WHEN props IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('props', props) END
    || CASE WHEN children = '[]'::jsonb THEN '{}'::jsonb ELSE jsonb_build_object('children', children) END
$$;

-- Các khối từ các nút khối của Tiptap
CREATE FUNCTION pg_temp.rich_blocks(nodes JSONB) RETURNS JSONB LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  blocks JSONB := '[]'::jsonb;
  node JSONB;
  item JSONB;
  item_kind TEXT;
  start_number INT;
  is_first_item BOOLEAN;
BEGIN
  FOR node IN SELECT value FROM jsonb_array_elements(COALESCE(nodes, '[]'::jsonb)) LOOP
    IF node->>'type' = 'heading' THEN
      blocks := blocks || jsonb_build_array(pg_temp.rich_block('heading', jsonb_build_object('level', LEAST(COALESCE((node->'attrs'->>'level')::int, 1), 4)), pg_temp.rich_inline(node->'content'), '[]'::jsonb));
    ELSIF node->>'type' IN ('bulletList', 'orderedList') THEN
      item_kind := CASE WHEN node->>'type' = 'bulletList' THEN 'bulletListItem' ELSE 'numberedListItem' END;
      start_number := COALESCE((node->'attrs'->>'start')::int, 1);
      is_first_item := true;
      FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(node->'content', '[]'::jsonb)) LOOP
        blocks := blocks || jsonb_build_array(pg_temp.rich_block(
          item_kind,
          CASE WHEN is_first_item AND item_kind = 'numberedListItem' AND start_number <> 1 THEN jsonb_build_object('start', start_number) END,
          CASE WHEN item->'content'->0->>'type' = 'paragraph' THEN pg_temp.rich_inline(item->'content'->0->'content') ELSE '[]'::jsonb END,
          pg_temp.rich_blocks(CASE WHEN item->'content'->0->>'type' = 'paragraph' THEN (item->'content') - 0 ELSE item->'content' END)));
        is_first_item := false;
      END LOOP;
    ELSE
      blocks := blocks || jsonb_build_array(pg_temp.rich_block('paragraph', NULL, pg_temp.rich_inline(node->'content'), '[]'::jsonb));
    END IF;
  END LOOP;
  RETURN blocks;
END
$$;

-- Duyệt cả cây JSON, đổi mọi văn bản Tiptap gặp được
CREATE FUNCTION pg_temp.rich_walk(value JSONB) RETURNS JSONB LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF jsonb_typeof(value) = 'object' THEN
    IF value->>'type' = 'doc' THEN RETURN pg_temp.rich_blocks(value->'content'); END IF;
    RETURN (SELECT COALESCE(jsonb_object_agg(key, pg_temp.rich_walk(child)), '{}'::jsonb) FROM jsonb_each(value) AS entries(key, child));
  END IF;
  IF jsonb_typeof(value) = 'array' THEN
    RETURN (SELECT COALESCE(jsonb_agg(pg_temp.rich_walk(child) ORDER BY position), '[]'::jsonb) FROM jsonb_array_elements(value) WITH ORDINALITY AS items(child, position));
  END IF;
  RETURN value;
END
$$;

UPDATE "FormTypeVersion" SET "sections" = pg_temp.rich_walk("sections") WHERE "sections"::text LIKE '%"doc"%';
UPDATE "Form" SET "answers" = pg_temp.rich_walk("answers") WHERE "answers"::text LIKE '%"doc"%';
UPDATE "Form" SET "formTypeSnapshot" = pg_temp.rich_walk("formTypeSnapshot") WHERE "formTypeSnapshot"::text LIKE '%"doc"%';
UPDATE "FormNote" SET "content" = pg_temp.rich_walk("content");
UPDATE "EmailSettings" SET "settings" = pg_temp.rich_walk("settings");

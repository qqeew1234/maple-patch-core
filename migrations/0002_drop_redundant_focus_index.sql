-- item_focus의 기본키 (patch_id, item_id)가 patch_id 조회를 이미 커버하므로
-- 0001에서 생성한 중복 인덱스를 제거합니다.
DROP INDEX IF EXISTS idx_item_focus_patch_id;

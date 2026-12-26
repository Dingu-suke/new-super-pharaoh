-- 同じ名前・同じ期は1人とみなし、最高記録だけを残す
DELETE FROM scores WHERE id NOT IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY name, COALESCE(ki, 0) ORDER BY score DESC, id ASC) AS n FROM scores
  ) WHERE n = 1
);

-- 期なし(NULL)どうしも同じ人として扱う
CREATE UNIQUE INDEX scores_person ON scores (name, COALESCE(ki, 0));

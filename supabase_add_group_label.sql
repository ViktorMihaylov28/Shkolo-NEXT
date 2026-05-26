-- SQL скрипт за добавяне на group_label колона в schedule таблицата
-- Изпълнете този скрипт в Supabase SQL Editor

-- Добавяне на колоната group_label
ALTER TABLE schedule ADD COLUMN IF NOT EXISTS group_label TEXT CHECK (group_label IN ('group_1', 'group_2'));

-- Създаване на индекс за по-бързо търсене (по избор)
CREATE INDEX IF NOT EXISTS idx_schedule_group_label ON schedule(group_label) WHERE group_label IS NOT NULL;

-- Проверка
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'schedule' AND column_name = 'group_label';

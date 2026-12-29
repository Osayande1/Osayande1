UPDATE `rooms` SET `width` = 4
WHERE `name` = 'Landing' AND `floor` = 1 AND `x` = 8 AND `y` = 5 AND `width` = 6
  AND `project_id` IN (SELECT `id` FROM `projects` WHERE `name` LIKE '%Complete Test House%');
--> statement-breakpoint
DELETE FROM `walls`
WHERE `name` IN ('Ground services wall', 'First services wall')
  AND `project_id` IN (SELECT `id` FROM `projects` WHERE `name` LIKE '%Complete Test House%');

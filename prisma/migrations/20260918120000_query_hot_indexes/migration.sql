-- Hot-path indexes for list loads, module stats, and FK lookups on update.

CREATE INDEX "Task_listId_parentId_archived_idx" ON "Task"("listId", "parentId", "archived");
CREATE INDEX "Task_moduleId_archived_idx" ON "Task"("moduleId", "archived");
CREATE INDEX "Task_createdById_idx" ON "Task"("createdById");
CREATE INDEX "Activity_userId_idx" ON "Activity"("userId");
CREATE INDEX "Notification_actorId_idx" ON "Notification"("actorId");
CREATE INDEX "Comment_userId_idx" ON "Comment"("userId");

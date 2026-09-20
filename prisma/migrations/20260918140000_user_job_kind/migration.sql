-- Optional job annotation: ENGINEER / PRODUCT / PM / OPS.

CREATE TYPE "JobKind" AS ENUM ('ENGINEER', 'PRODUCT', 'PM', 'OPS');

ALTER TABLE "User" ADD COLUMN "jobKind" "JobKind";

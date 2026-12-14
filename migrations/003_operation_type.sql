-- Add operation_type column to distinguish apply from undo operations
-- This is critical for crash recovery to apply correct logic.
-- Existing rows keep NULL so recovery can detect legacy operations
-- whose direction was never recorded instead of guessing 'apply'.
ALTER TABLE operations ADD COLUMN operation_type TEXT CHECK(operation_type IN ('apply', 'undo'));

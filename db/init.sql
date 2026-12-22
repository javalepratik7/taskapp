-- init.sql: run this once to set up the database.
-- Example: mysql -u root -p < db/init.sql

-- Create the database if it doesn't exist yet
CREATE DATABASE IF NOT EXISTS taskapp;
USE taskapp;

-- The tasks table holds one row per task
CREATE TABLE IF NOT EXISTS tasks (
  id         INT AUTO_INCREMENT PRIMARY KEY,          -- unique id, increases automatically
  title      VARCHAR(255) NOT NULL,                   -- the task text
  done       BOOLEAN NOT NULL DEFAULT FALSE,          -- has the task been completed?
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP -- when the task was added
);

-- A sample row so the list isn't empty the first time
INSERT INTO tasks (title) VALUES ('My first task');

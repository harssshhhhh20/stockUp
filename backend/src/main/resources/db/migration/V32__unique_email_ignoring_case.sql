CREATE UNIQUE INDEX users_email_case_insensitive_key ON users (lower(email));

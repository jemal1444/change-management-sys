CREATE USER bitscom_app WITH PASSWORD 'bitscom_dev_password';
CREATE DATABASE bitscom OWNER bitscom_app;
GRANT ALL PRIVILEGES ON DATABASE bitscom TO bitscom_app;

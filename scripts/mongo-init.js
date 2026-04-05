// MongoDB initialization script
// Runs once when the container is first created

db = db.getSiblingDB('expense-tracker');

db.createCollection('users');
db.createCollection('expenses');

print('expense-tracker database initialized');

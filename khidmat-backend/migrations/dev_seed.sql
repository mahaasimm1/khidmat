-- TEST DATA for your development Supabase project only. NEVER run on the NGO's database.
-- Run after ngo_schema_copy.sql and a_money.sql.

-- The test admin is created with: node scripts/create-admin.js admin@test.local admin123 Test Admin
-- (a Supabase Auth account, like the website's logins).
-- Test donor (created through the app signup): donor@test.local / donor123

insert into causes (title, description, goal_amount, raised_amount, donation_type, category) values
  ('Clean Water', 'Hand pumps and water filters for villages in Tharparkar.', 100000, 40000, 'Both', 'Healthcare'),
  ('School Books', 'Books and stationery for 200 students.', 50000, 10000, 'Regular Donation', 'Education'),
  ('Flood Relief', 'Emergency food and shelter for flood-affected families.', 200000, 0, 'Both', 'Emergency');

insert into events (title, description, event_type, location, event_date, max_volunteers) values
  ('Ramadan Food Drive', 'Packing and distributing ration bags.', 'distribution', 'Karachi', current_date + 7, 25),
  ('Iftar for 500', 'Serving iftar at the community centre.', 'iftar', 'Karachi', current_date + 14, 40);

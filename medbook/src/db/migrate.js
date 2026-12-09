const { pool } = require("./pool");

async function migrate() {
  await pool.query(`
    create table if not exists patients (
      id serial primary key,
      name varchar(150) not null,
      phone varchar(30) not null
    );

    create table if not exists users (
      id serial primary key,
      name varchar(150) not null,
      email varchar(150) unique not null,
      demo_password varchar(80) not null default 'demo123',
      role varchar(20) not null check (role in ('patient', 'staff')),
      patient_id integer references patients(id)
    );

    alter table users add column if not exists demo_password varchar(80) not null default 'demo123';

    create table if not exists specializations (
      id serial primary key,
      name varchar(120) unique not null
    );

    create table if not exists doctors (
      id serial primary key,
      name varchar(150) not null,
      title varchar(150) not null,
      room varchar(50) not null,
      specialization_id integer not null references specializations(id)
    );

    create table if not exists slots (
      id serial primary key,
      doctor_id integer not null references doctors(id),
      date date not null,
      start_time time not null,
      end_time time not null,
      status varchar(20) not null default 'available' check (status in ('available', 'booked'))
    );

    create table if not exists appointments (
      id serial primary key,
      patient_id integer not null references patients(id),
      slot_id integer not null references slots(id),
      status varchar(20) not null default 'booked' check (status in ('booked', 'confirmed', 'cancelled')),
      type varchar(20) not null default 'in_person' check (type in ('in_person', 'online')),
      created_at timestamptz not null default now()
    );

    create unique index if not exists one_active_appointment_per_slot
      on appointments(slot_id)
      where status in ('booked', 'confirmed');

    -- ===== Waitlist (Dynamic Appointment Rescheduling & Waiting List) =====
    -- Chỉ thêm bảng mới, không sửa bảng cũ (ADR-003). Slot đang có offer mở vẫn 'available';
    -- việc giữ chỗ được thể hiện bằng slot_offers (ADR-008).

    create table if not exists waitlist_entries (
      id serial primary key,
      patient_id integer not null references patients(id),
      doctor_id integer not null references doctors(id),
      date_from date not null,
      date_to date not null,
      type varchar(20) check (type in ('in_person', 'online')),
      current_appointment_id integer references appointments(id),
      status varchar(20) not null default 'waiting'
        check (status in ('waiting', 'offered', 'fulfilled', 'removed', 'expired')),
      miss_count integer not null default 0,
      created_by integer references users(id),
      created_at timestamptz not null default now(),
      closed_at timestamptz,
      check (date_to >= date_from)
    );

    -- A1 (đã chốt): trùng = cùng bác sĩ + khoảng ngày giao nhau (mục đang mở).
    -- Unique index không biểu diễn được "giao nhau", nên dùng exclusion constraint (cần btree_gist,
    -- là extension "trusted" từ PostgreSQL 13). Service kiểm trước dưới khóa bệnh nhân; constraint là lưới an toàn.
    drop index if exists one_open_entry_per_patient_doctor;
    create extension if not exists btree_gist;
    do $$
    begin
      if not exists (select 1 from pg_constraint where conname = 'no_overlapping_open_entries') then
        alter table waitlist_entries add constraint no_overlapping_open_entries
          exclude using gist (
            patient_id with =,
            doctor_id with =,
            daterange(date_from, date_to, '[]') with &&
          ) where (status in ('waiting', 'offered'));
      end if;
    end $$;
    create index if not exists waitlist_entries_open_by_patient
      on waitlist_entries(patient_id, doctor_id)
      where status in ('waiting', 'offered');

    create index if not exists waitlist_entries_matching
      on waitlist_entries(doctor_id, created_at)
      where status = 'waiting';

    create table if not exists slot_offers (
      id serial primary key,
      entry_id integer not null references waitlist_entries(id),
      slot_id integer not null references slots(id),
      patient_id integer not null references patients(id),
      status varchar(20) not null default 'offered'
        check (status in ('offered', 'accepted', 'declined', 'expired', 'cancelled', 'unavailable')),
      expires_at timestamptz not null,
      created_at timestamptz not null default now(),
      resolved_at timestamptz,
      resolved_by integer references users(id),
      reason text,
      appointment_id integer references appointments(id)
    );

    create unique index if not exists one_open_offer_per_slot
      on slot_offers(slot_id) where status = 'offered';

    create unique index if not exists one_open_offer_per_patient
      on slot_offers(patient_id) where status = 'offered';

    create index if not exists slot_offers_open_expiry
      on slot_offers(expires_at) where status = 'offered';

    create table if not exists notifications (
      id serial primary key,
      user_id integer not null references users(id),
      kind varchar(40) not null,
      message text not null,
      offer_id integer references slot_offers(id),
      created_at timestamptz not null default now(),
      read_at timestamptz
    );

    create index if not exists notifications_by_user
      on notifications(user_id, created_at desc);

    -- DEF-04: "create table if not exists" không sửa bảng đã tồn tại từ bản thử nghiệm trước.
    alter table waitlist_entries alter column type drop not null;
    alter table waitlist_entries alter column type drop default;

  `);

  await assertWaitlistSchema();
}

// DEF-04: dừng khởi động với thông báo rõ nếu bảng waitlist cũ thiếu cột.
const WAITLIST_COLUMNS = {
  waitlist_entries: ["patient_id", "doctor_id", "date_from", "date_to", "type", "current_appointment_id",
    "status", "miss_count", "created_by", "created_at", "closed_at"],
  slot_offers: ["entry_id", "slot_id", "patient_id", "status", "expires_at", "created_at", "resolved_at",
    "resolved_by", "reason", "appointment_id"],
  notifications: ["user_id", "kind", "message", "offer_id", "created_at", "read_at"],
};

async function assertWaitlistSchema() {
  const { rows } = await pool.query(
    `select table_name, column_name from information_schema.columns
     where table_schema = current_schema() and table_name = any($1)`,
    [Object.keys(WAITLIST_COLUMNS)],
  );
  const present = new Set(rows.map((r) => `${r.table_name}.${r.column_name}`));
  const missing = Object.entries(WAITLIST_COLUMNS)
    .flatMap(([table, columns]) => columns.map((column) => `${table}.${column}`))
    .filter((name) => !present.has(name));
  if (missing.length) {
    throw new Error(`Schema waitlist lệch phiên bản, thiếu cột: ${missing.join(", ")}`);
  }
}

if (require.main === module) {
  migrate()
    .then(() => pool.end())
    .catch((error) => {
      console.error(error);
      pool.end().finally(() => process.exit(1));
    });
}

module.exports = { migrate };

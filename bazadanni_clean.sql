ï»¿--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.9

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'SQL_ASCII';
SET standard_conforming_strings = off;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET escape_string_warning = off;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: absence_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.absence_type AS ENUM (
    'excused',
    'unexcused',
    'late'
);


--
-- Name: app_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.app_role AS ENUM (
    'admin',
    'teacher',
    'parent',
    'student'
);


--
-- Name: grade_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.grade_type AS ENUM (
    'control',
    'exam',
    'homework',
    'oral',
    'project'
);


--
-- Name: remark_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.remark_type AS ENUM (
    'praise',
    'warning'
);


--
-- Name: submission_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.submission_status AS ENUM (
    'pending',
    'submitted',
    'graded'
);


--
-- Name: get_user_roles(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_user_roles(_user_id uuid) RETURNS SETOF public.app_role
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT role FROM public.user_roles WHERE user_id = _user_id
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE _role app_role;
BEGIN
  INSERT INTO public.profiles (id, email, first_name, last_name)
  VALUES (NEW.id, NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'last_name', ''));
  _role := COALESCE((NEW.raw_user_meta_data->>'role')::app_role, 'student');
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role);
  IF _role = 'student' THEN
    INSERT INTO public.students (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;


--
-- Name: has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;


--
-- Name: is_parent_of(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_parent_of(_parent uuid, _student uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM public.students WHERE user_id = _student AND parent_id = _parent)
$$;


--
-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;


--
-- Name: teacher_teaches_student(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.teacher_teaches_student(_teacher uuid, _student uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teacher_subjects ts
    JOIN public.students s ON s.class_id = ts.class_id
    WHERE ts.teacher_id = _teacher AND s.user_id = _student
  )
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: absences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.absences (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    subject_id uuid,
    teacher_id uuid,
    absence_type public.absence_type DEFAULT 'unexcused'::public.absence_type NOT NULL,
    date date DEFAULT CURRENT_DATE NOT NULL,
    period integer,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lesson_id uuid
);


--
-- Name: classes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.classes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    school_year text DEFAULT '2025/2026'::text NOT NULL,
    homeroom_teacher_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: curriculum_topics; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.curriculum_topics (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    class_id uuid NOT NULL,
    subject_id uuid NOT NULL,
    school_year text DEFAULT '2025/2026'::text NOT NULL,
    order_no integer DEFAULT 1 NOT NULL,
    title text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: grades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.grades (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    subject_id uuid NOT NULL,
    teacher_id uuid NOT NULL,
    value numeric(3,2) NOT NULL,
    grade_type public.grade_type DEFAULT 'oral'::public.grade_type NOT NULL,
    note text,
    date date DEFAULT CURRENT_DATE NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lesson_id uuid,
    CONSTRAINT grades_value_check CHECK (((value >= (2)::numeric) AND (value <= (6)::numeric)))
);


--
-- Name: holidays; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.holidays (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: homework; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.homework (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text,
    class_id uuid NOT NULL,
    subject_id uuid NOT NULL,
    teacher_id uuid NOT NULL,
    due_date timestamp with time zone NOT NULL,
    attachment_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: homework_submissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.homework_submissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    homework_id uuid NOT NULL,
    student_id uuid NOT NULL,
    status public.submission_status DEFAULT 'pending'::public.submission_status NOT NULL,
    submitted_at timestamp with time zone,
    attachment_url text,
    grade numeric(3,2)
);


--
-- Name: lessons; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lessons (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    class_id uuid NOT NULL,
    subject_id uuid NOT NULL,
    schedule_id uuid,
    date date DEFAULT CURRENT_DATE NOT NULL,
    period integer NOT NULL,
    topic text NOT NULL,
    notes text,
    status text DEFAULT 'held'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    topic_id uuid
);


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sender_id uuid NOT NULL,
    recipient_id uuid NOT NULL,
    subject text,
    body text NOT NULL,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    first_name text DEFAULT ''::text NOT NULL,
    last_name text DEFAULT ''::text NOT NULL,
    email text NOT NULL,
    avatar_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: remarks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.remarks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    teacher_id uuid NOT NULL,
    subject_id uuid,
    lesson_id uuid,
    remark_type public.remark_type DEFAULT 'praise'::public.remark_type NOT NULL,
    text text NOT NULL,
    date date DEFAULT CURRENT_DATE NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: schedule; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schedule (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    class_id uuid NOT NULL,
    subject_id uuid NOT NULL,
    teacher_id uuid NOT NULL,
    day_of_week integer NOT NULL,
    period integer NOT NULL,
    room text,
    start_time time without time zone,
    end_time time without time zone,
    CONSTRAINT schedule_day_of_week_check CHECK (((day_of_week >= 1) AND (day_of_week <= 7))),
    CONSTRAINT schedule_period_check CHECK (((period >= 1) AND (period <= 10)))
);


--
-- Name: students; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.students (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    class_id uuid,
    parent_id uuid,
    student_number text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: subjects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subjects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    code text,
    color text DEFAULT '#3b82f6'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: teacher_subjects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.teacher_subjects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    subject_id uuid NOT NULL,
    class_id uuid NOT NULL
);


--
-- Name: terms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.terms (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    school_year text DEFAULT '2025/2026'::text NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Data for Name: absences; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.absences (id, student_id, subject_id, teacher_id, absence_type, date, period, note, created_at, lesson_id) FROM stdin;
ea4f7f1e-296b-4b3b-9f3f-9101c4a33d12	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	late	2026-05-06	4	\N	2026-05-06 16:51:48.635934+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
d3f7347e-406c-4af9-b1ab-64193a21776a	ff2f431f-9c9c-472c-b0dc-3c702fda5701	\N	98b78c0b-7c84-40e9-89a9-e3d5be663124	late	2026-05-05	1	\N	2026-05-05 18:23:25.480739+00	\N
\.
--
-- Data for Name: classes; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.classes (id, name, school_year, homeroom_teacher_id, created_at) FROM stdin;
c7015a71-4e7f-4e97-9447-a498cf6b1bac	9Ð	2025/2026	\N	2026-04-27 21:02:20.812601+00
5c77b60d-c17a-4920-8637-3351995f5656	9Ð‘	2025/2026	\N	2026-04-28 17:40:49.830086+00
0da6515c-76a5-4e88-9be6-95285765b6b5	11Ð’	2025/2026	871d6753-75a2-4337-8634-59b358515198	2026-05-03 17:37:27.600164+00
0679d8f3-cf0b-41b3-a155-23003d46d4e0	10Ð’	2024/2025	\N	2026-05-10 09:11:50.6583+00
6767bf50-d062-490e-ad9c-d2c509897f06	8Ð	2025/2026	9d52f768-53ee-4eef-855f-6ce3564f2f12	2026-04-27 21:02:20.812601+00
c0052f35-19b5-43f1-b748-ce552607185a	8Ð‘	2025/2026	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	2026-04-27 21:02:20.812601+00
9449fa9a-b188-41e4-a1bd-f03f8695596b	8Ð’	2025/2026	d3301649-e6bf-4ecf-978c-75470ea696ce	2026-05-10 19:23:53.902441+00
5dcbc044-5c06-4642-9480-c3d41cbb49b8	8Ð“	2025/2026	80957de6-bf2b-49c1-9665-4275d4274b5f	2026-05-10 19:47:02.805754+00
\.
--
-- Data for Name: curriculum_topics; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.curriculum_topics (id, class_id, subject_id, school_year, order_no, title, description, created_at, updated_at) FROM stdin;
094432df-abe4-49ea-8649-6cf3a28db585	c0052f35-19b5-43f1-b748-ce552607185a	93c0b311-b23e-4fc3-96b7-53cb517ad4b1	2025/2026	1	Past Simple	\N	2026-05-02 10:38:16.822864+00	2026-05-02 10:38:16.822864+00
ded1ac49-41ef-4af0-bef9-d694065c9d22	c0052f35-19b5-43f1-b748-ce552607185a	93c0b311-b23e-4fc3-96b7-53cb517ad4b1	2025/2026	2	test2	\N	2026-05-02 10:38:26.181257+00	2026-05-02 10:38:26.181257+00
2b1d1f56-d3c3-4c64-8425-a587832c2c33	0da6515c-76a5-4e88-9be6-95285765b6b5	8fcb18b8-7e3b-4677-9374-127079f920ca	2025/2026	1	ÐŸÑ€Ð¾Ð³Ñ€Ð°Ð¼Ð¸Ñ€Ð°Ð½Ðµ Ð½Ð° Ð•Ð¼Ð¸Ð»	\N	2026-05-05 17:55:02.358965+00	2026-05-05 17:55:02.358965+00
51da5363-89f0-44f6-8c7e-7a6e5be7919d	0da6515c-76a5-4e88-9be6-95285765b6b5	93c0b311-b23e-4fc3-96b7-53cb517ad4b1	2025/2026	1	Ð•Ð¼Ð¸Ð»Ð¸ÑÐ½ Ð¸ÑÐºÐ° Ð´Ð° ÑƒÑ‡Ð¸ Ð°Ð½Ð³Ð»Ð¸Ð¹ÑÐºÐ¸	\N	2026-05-05 18:01:22.519636+00	2026-05-05 18:01:22.519636+00
\.
--
-- Data for Name: grades; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.grades (id, student_id, subject_id, teacher_id, value, grade_type, note, date, created_at, lesson_id) FROM stdin;
43860a08-ee00-4dfd-b1bc-4f29ba50c79f	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 15:55:57.956132+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
f940781e-16a6-46cc-bf92-56e3b10e4244	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 15:56:00.856616+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
adeed1bc-b737-4eee-87cb-dff8767a9ab9	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 15:56:12.136351+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
7dfafb53-8cc8-44ff-a683-aa4fc5d39736	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	5.00	oral	\N	2026-05-06	2026-05-06 15:56:12.835427+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
23d09935-eb9f-41a1-9717-6b4461f2d097	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:13.302338+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
1213925a-ebe8-43bf-b98e-5320404c3ec7	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:13.577433+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
321bdcae-f21c-4be7-ba2a-bc8875c7a66f	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:13.755555+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
3505f90d-cd01-44ad-8265-fe524b7a02e9	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:13.952183+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
2b97db0e-f0fe-4ab9-9d8f-ac9957d446fb	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:14.128155+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
cbcc209a-2ffa-43bc-bb2f-2acbadb88f68	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:14.261325+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
13b0fb6a-721e-4523-b64d-04eeed198e08	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:14.423145+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
d9150a12-7897-4b9c-a136-9fc059ff9575	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:14.70838+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
9878449a-201b-4120-8f5e-511a95bdb503	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:14.84477+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
ad7ec903-4f84-4828-905f-b5964602da5b	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:14.988731+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
cce2d571-5fa4-4e21-a2c3-7dce383e1836	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:15.124403+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
d4965c79-a964-467e-9ccf-7ff9b6a60902	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:15.272995+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
a9446d66-c578-4f8a-b6a7-7d83abf9a076	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:15.413113+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
a3143f88-bbd0-4128-970f-e97af2fa95a1	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:15.57453+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
3e4a8719-6ef3-43f3-ba15-e95993b2e551	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:15.721843+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
8f548395-525d-459f-828e-790b9540d7c8	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:15.842276+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
28d9a46a-4b5f-406b-89bb-e58c6f3bb9b4	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:15.989091+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
333cc7e3-fd60-4558-8af5-a363ac2f3227	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 15:56:16.159705+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
0611bd4b-c7e1-4df8-84dd-c1cb404edb97	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:19.379936+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
b60e28ad-8174-45cc-bfbb-2aba2a19927c	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:19.539195+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
3e433d3d-8cdf-47e1-9b4f-73b7c4ca5cce	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:19.685172+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
8e7733d4-ed8b-408c-997e-8e3a6e9f23be	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:19.840251+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
9c387358-cd9c-4c34-9e45-5f0464383bf4	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:20.014555+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
4f95bed8-3497-4af4-815b-24f10567fc07	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:20.171396+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
33d35253-9c40-473c-abd3-981b7fbd0ba7	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:20.840672+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
0802fe1f-5b96-45b7-804b-93fc48f99dd3	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:20.975269+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
ad04bfb5-900d-426b-84f4-64a37d53941b	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:21.121911+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
c64396b6-9f81-46c6-8ee4-43c65337e3ca	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:21.268853+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
45ab7668-5701-48c4-ae99-04e57b2bcb69	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:21.420519+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
90d44467-6a08-4ee1-8b31-5de2afc8830a	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-06	2026-05-06 16:24:21.561662+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
f8fab24a-659c-4122-9687-d1168a5b804e	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:30.371477+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
d0e40bd5-00aa-4bb9-bebf-27104420139a	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:30.5072+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
81f9b5d9-e190-4858-94cc-d891100a7d49	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:30.650868+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
efa91eed-4142-4155-987d-53faf781736d	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:30.803151+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
b2d4234b-914a-4e5c-b9e3-8f721ad16915	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:30.940406+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
c358f0a4-ef73-4641-900f-aa66c51b03c7	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:31.089007+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
d2040583-88dd-47b9-9bbd-b72b703c0b01	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:31.794266+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
043472ee-402d-4a3e-a7d1-d142414ec72b	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:31.944854+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
f70fdd88-f558-4234-be30-a8c86ee38991	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:32.240286+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
a34d7ab0-8082-4c79-867b-3e69b06d9df4	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:32.394337+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
c62d0b2c-8140-4035-8f55-e1b2894af53f	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:32.549577+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
a5d0534a-c8be-4cd0-989c-9459e3368887	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:32.694732+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
986cb9e6-efc5-4af6-9aae-38c02f2c1190	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:32.839727+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
432cd94f-9197-4db0-90e2-520c6626be4a	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:33.12029+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
75b66c0d-9c3c-40de-be9d-20c24e8b6443	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:33.436423+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
48e78cbd-2eff-4027-8edb-eb8395633175	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:34.070228+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
f9095fa6-7859-4a9d-bc01-bcb9e802ee9d	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:34.258693+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
20676697-d14d-4509-a8a5-30b9652f641f	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:54.362366+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
50fc54f4-d6bc-4c26-9a35-6b7944738878	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:54.4812+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
4564c159-b450-429f-bc89-74a4764b8ff1	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:55.240174+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
b83f5f6a-b27b-4be3-b0d6-5998eaf7280d	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:55.392761+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
d50fe4c3-1e05-4a38-8e02-798800aa221a	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:55.549743+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
0600c969-53a6-4d52-aa90-828d1a1b35ec	d57dda76-5457-4047-994f-b1400ae7134e	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:24:55.704627+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
f3c54792-61db-421c-8871-8f4b79b4d95d	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:25:12.287569+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
b2a9ffaf-27d7-4132-9917-1cc9262ffa75	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:25:12.42293+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
ae13fd08-45df-4c30-a0f3-7a1df5b690c3	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:25:12.552983+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
e7f2f2df-89ad-46e9-a6ce-28abb01a80af	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:25:12.704976+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
074978fb-7ce4-4bee-825d-c84ebdbf7a00	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:25:13.024075+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
3bd8fd9e-d478-4fa4-9f11-79f182c96ed4	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:25:13.356713+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
ac6e0614-aa76-41e3-a4eb-b88337c622a2	9de540c3-e075-4298-8b11-ab905fe95afd	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:25:13.803267+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
fee370ab-6919-44e6-b71f-2ecdc47d1fb6	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:30:13.701196+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
4efc7cc2-74d6-4e90-baa5-849d0f19cf07	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:30:13.844492+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
1d2e5671-6a4c-460f-b49c-3f5ea75c448a	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:30:13.977547+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
e6e9e5a6-a3f4-45a7-91e6-09a055867182	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 16:30:14.471156+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
4a7041dd-6e59-4680-aad0-d4982c3cb576	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:30:15.410155+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
daf76fb8-4475-490e-abc5-a51a23802c8e	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:30:15.559473+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
54398a3c-1da4-4328-8f2a-8e2db4c269a5	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	4.00	oral	\N	2026-05-06	2026-05-06 16:30:15.720972+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
07d1e9b8-059d-4a92-8612-7111fa67dcc9	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	2.00	oral	\N	2026-05-06	2026-05-06 18:00:27.999737+00	1f84c3e5-25e4-49e7-a9c4-134766b053d5
1eeb9b01-4303-4621-acd1-55a70fb8f317	ff2f431f-9c9c-472c-b0dc-3c702fda5701	65a72256-b6bb-4ff3-9429-56ed4a624ce6	98b78c0b-7c84-40e9-89a9-e3d5be663124	6.00	oral	\N	2026-05-15	2026-05-07 19:18:14.59144+00	7888f3ce-a7c3-4ba7-a21f-2b508b874c6c
\.
--
-- Data for Name: holidays; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.holidays (id, name, start_date, end_date, created_at) FROM stdin;
cffa15a6-46b4-4bc7-8770-3033fdcc8fd4	�ен на Независимос��а на ��`лгаѬия	2025-09-22	2025-09-22	2026-05-09 11:50:52.027651+00
30faada4-5651-44de-be32-af7c1f162a01	�"сенна вакан� ия	2025-10-31	2025-11-03	2026-05-09 11:51:25.944808+00
75f614f3-c7cf-4f90-9599-273aed9d775d	�SеждђсѬо�!на вакан� ия	2026-02-02	2026-02-02	2026-05-09 11:52:25.358297+00
8af5f91a-b4d3-4092-86fb-6995c65d90d6	Неђ�!ебен ден	2026-03-02	2026-03-02	2026-05-09 11:52:53.688034+00
eed5ce04-19e8-4b6a-8fb9-27398395a75d	�ен на �~свобождение�о на ��`лгаѬия	2026-03-03	2026-03-03	2026-05-09 11:53:04.916384+00
ad583194-1d45-44a7-bb30-a9f46d8d270a	�aоледна вакан� ия	2025-12-24	2026-01-04	2026-05-09 11:54:16.091014+00
88e07b06-7ba3-4838-8725-1efbbac3053c	�xѬоле�на вакан� ия	2026-04-06	2026-04-13	2026-05-09 11:54:43.681008+00
2e7cee91-9991-43db-8209-bc1eedb0665a	Неђ�!ебен ден	2026-04-20	2026-04-20	2026-05-09 11:55:05.785797+00
27cc8c27-149a-44a3-b279-bb762c9ac227	�ен на �Ѭђда и на междђнаѬодна�а Ѭабо�ни�!еска солидаѬнос�	2026-05-01	2026-05-01	2026-05-09 11:55:22.83303+00
0d42c8af-a2cb-4aac-9741-b843ab6d3368	�еѬг�Rовден, �ен на �&ѬабѬос��а и пѬазник на ��`лгаѬска�а аѬмия	2026-05-06	2026-05-06	2026-05-09 11:55:38.569686+00
a467086a-96c6-445a-8ee2-fb4c8e94e83b	�xа�Ѭонен пѬазник	2026-05-11	2026-05-11	2026-05-09 11:55:51.90043+00
f9466d98-9b82-4700-b6df-7d95febf23ea	���� по б�`лгаѬски език и ли�еѬа�ђѬа	2026-05-20	2026-05-20	2026-05-09 11:56:08.6864+00
0b89b0a4-020a-44ae-b6a5-00306d1c83d1	�����x�x�a пѬак�ика на пѬо�есия�а	2026-05-21	2026-05-21	2026-05-09 11:56:21.711998+00
6b1ca62b-ca79-4c6a-b21d-cf7092687ad3	���� в�оѬи	2026-05-22	2026-05-22	2026-05-09 11:56:31.947733+00
9d9d4e16-58f6-4697-8052-0374de14f58e	�ен на све�и�е бѬа�я �aиѬил и �Sе�одий, на б�`лгаѬска�а азбђка, пѬосве�а и кђл�ђѬа 	2026-05-25	2026-05-25	2026-05-09 11:56:45.354072+00
86d7eaaf-0e90-4358-a218-23fc82858f83	Н��~ 10 клас	2026-06-17	2026-06-17	2026-05-09 11:57:03.573323+00
83653bea-18bc-4b2b-91cc-85ade93f7d3a	СпоѬ�ен пѬазник	2026-06-18	2026-06-18	2026-05-09 11:57:16.373489+00
76008706-349d-4f76-b6d8-7f19e5d9d169	Н��~ 10 клас	2026-06-19	2026-06-19	2026-05-09 11:57:27.862611+00
\.
--
-- Data for Name: homework; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.homework (id, title, description, class_id, subject_id, teacher_id, due_date, attachment_url, created_at) FROM stdin;
a7503987-3053-4f4f-871c-ae9f6346ccb0	Тес�	ÃâÃÂµÃÂÃâ	c0052f35-19b5-43f1-b748-ce552607185a	8900d5a9-54b2-40a2-9f3f-cce625a528ee	5bb34209-4843-43b6-a06b-afba0075b9d6	2026-12-09 10:30:00+00	\N	2026-04-28 14:58:26.095747+00
\.
--
-- Data for Name: homework_submissions; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.homework_submissions (id, homework_id, student_id, status, submitted_at, attachment_url, grade) FROM stdin;
\.
--
-- Data for Name: lessons; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.lessons (id, teacher_id, class_id, subject_id, schedule_id, date, period, topic, notes, status, created_at, updated_at, topic_id) FROM stdin;
1f84c3e5-25e4-49e7-a9c4-134766b053d5	98b78c0b-7c84-40e9-89a9-e3d5be663124	0da6515c-76a5-4e88-9be6-95285765b6b5	65a72256-b6bb-4ff3-9429-56ed4a624ce6	\N	2026-05-06	4	СФ�Х	\N	held	2026-05-06 15:55:12.690198+00	2026-05-08 18:24:13.401757+00	\N
f359d090-1f86-4cdd-9ec8-67646e6bbf0e	98b78c0b-7c84-40e9-89a9-e3d5be663124	0da6515c-76a5-4e88-9be6-95285765b6b5	65a72256-b6bb-4ff3-9429-56ed4a624ce6	\N	2026-05-08	4	iujbhbu	\N	held	2026-05-07 17:17:17.644586+00	2026-05-08 18:24:13.401757+00	\N
7888f3ce-a7c3-4ba7-a21f-2b508b874c6c	98b78c0b-7c84-40e9-89a9-e3d5be663124	0da6515c-76a5-4e88-9be6-95285765b6b5	65a72256-b6bb-4ff3-9429-56ed4a624ce6	\N	2026-05-15	4	Час	{}	held	2026-05-07 19:18:14.457472+00	2026-05-08 18:24:13.401757+00	\N
5aa4a0d8-5436-4512-8412-21b64115cb82	98b78c0b-7c84-40e9-89a9-e3d5be663124	c0052f35-19b5-43f1-b748-ce552607185a	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	\N	2026-05-04	1	nnn	{"educationType":"present","lessonType":"upr","homeworkText":"","homeworkDueDate":"","homeworkFileName":""}	held	2026-05-07 18:06:46.215698+00	2026-05-10 19:02:51.387295+00	\N
7d7dc0cd-f6af-47b3-ad5e-db94898d1ccb	98b78c0b-7c84-40e9-89a9-e3d5be663124	0da6515c-76a5-4e88-9be6-95285765b6b5	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	d6ffe52e-ab66-4a8e-8cb2-1cb7118b070d	2026-05-15	7	дкгскдгкдг	{"educationType":"present","lessonType":"nz","homeworkText":"","homeworkDueDate":"","homeworkFileName":""}	held	2026-05-14 14:25:53.751466+00	2026-05-14 14:25:53.751466+00	\N
\.
--
-- Data for Name: messages; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.messages (id, sender_id, recipient_id, subject, body, read_at, created_at) FROM stdin;
b67c4ff4-5494-4bb2-bdec-fd588545c392	f50b9029-3588-4696-b340-abd0aaf630ca	d57dda76-5457-4047-994f-b1400ae7134e	\N	абе	\N	2026-04-28 14:53:39.217469+00
befc4c79-70ab-4c83-b1e2-5cb550763084	f50b9029-3588-4696-b340-abd0aaf630ca	d57dda76-5457-4047-994f-b1400ae7134e	\N	има пѬоблем	\N	2026-04-28 14:53:43.569903+00
a818b805-2de0-4d2e-913b-4c903a03d8e8	f50b9029-3588-4696-b340-abd0aaf630ca	5bb34209-4843-43b6-a06b-afba0075b9d6	\N	test	2026-04-28 17:28:46.387+00	2026-04-28 15:38:13.957737+00
3e996343-0cc4-4384-9063-819d3fbdd151	f50b9029-3588-4696-b340-abd0aaf630ca	5bb34209-4843-43b6-a06b-afba0075b9d6	\N	test	2026-04-28 17:28:46.387+00	2026-04-28 15:38:15.733127+00
1cd8558b-1108-4861-b148-a010c33601fd	5bb34209-4843-43b6-a06b-afba0075b9d6	f50b9029-3588-4696-b340-abd0aaf630ca	\N	test	\N	2026-04-28 17:28:49.255087+00
949affb0-95d8-417a-9128-39b677789362	5bb34209-4843-43b6-a06b-afba0075b9d6	f50b9029-3588-4696-b340-abd0aaf630ca	\N	Ѭабо�и	\N	2026-04-28 17:28:51.41209+00
b280e7f1-588f-43a3-bb23-b61142a80552	3556f553-eed0-4357-920a-a2636c58fd95	29e98a3c-b796-43c7-ad4c-2ff2b0cf325f	\N	op	\N	2026-04-28 17:54:47.326611+00
c2880106-2769-4d17-88dd-d2ebd1d03a33	eee3eabe-b6c0-4f0b-8467-59241b90ccb1	9de540c3-e075-4298-8b11-ab905fe95afd	\N	емо	\N	2026-04-28 18:32:57.465356+00
07689cec-ba5d-4102-b43c-a8decf548cfb	98b78c0b-7c84-40e9-89a9-e3d5be663124	eee3eabe-b6c0-4f0b-8467-59241b90ccb1	\N	емил	2026-05-06 16:31:51.122+00	2026-04-28 18:51:21.582934+00
d265e18c-9eda-403b-a8a4-dfdb87b974c0	98b78c0b-7c84-40e9-89a9-e3d5be663124	eee3eabe-b6c0-4f0b-8467-59241b90ccb1	\N	�"миле	2026-05-06 16:31:51.122+00	2026-05-06 16:31:04.03877+00
ee041488-573c-4716-ba87-1a4147ced66a	eee3eabe-b6c0-4f0b-8467-59241b90ccb1	98b78c0b-7c84-40e9-89a9-e3d5be663124	\N	�дѬавей	2026-05-06 16:31:55.715+00	2026-05-06 16:31:55.690496+00
fcd072b5-f509-4297-879e-9d6fd1a7f550	98b78c0b-7c84-40e9-89a9-e3d5be663124	eee3eabe-b6c0-4f0b-8467-59241b90ccb1	\N	�"й �"мо	2026-05-06 16:46:55.889+00	2026-05-06 16:32:07.788079+00
\.
--
-- Data for Name: profiles; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.profiles (id, first_name, last_name, email, avatar_url, created_at, updated_at) FROM stdin;
d57dda76-5457-4047-994f-b1400ae7134e	Emil	Emilov	emiliqn@gmail.com	\N	2026-04-28 04:22:28.508755+00	2026-04-28 04:22:28.508755+00
ff2f431f-9c9c-472c-b0dc-3c702fda5701	Emil	Emilov	emiliqnemiliv@gmail.com	\N	2026-04-28 04:24:31.12597+00	2026-04-28 04:24:31.12597+00
29e98a3c-b796-43c7-ad4c-2ff2b0cf325f	Goshko	Georgiev	g.gosho@gmail.com	\N	2026-04-28 04:27:00.556432+00	2026-04-28 04:27:00.556432+00
5bb34209-4843-43b6-a06b-afba0075b9d6	Test	Test	testadmin@gmail.com	\N	2026-04-28 14:50:53.089633+00	2026-04-28 14:50:53.089633+00
f50b9029-3588-4696-b340-abd0aaf630ca	test2	test2	testteacher2@gmail.com	\N	2026-04-28 14:53:14.934021+00	2026-04-28 14:53:14.934021+00
3556f553-eed0-4357-920a-a2636c58fd95	Emil	Admin	emiladmin@gmail.com	\N	2026-04-28 17:46:10.164472+00	2026-04-28 17:46:10.164472+00
9de540c3-e075-4298-8b11-ab905fe95afd	emil	2	testtest@gmail.com	\N	2026-04-28 18:24:00.067829+00	2026-04-28 18:24:00.067829+00
eee3eabe-b6c0-4f0b-8467-59241b90ccb1	Mitio	Mitev	mitev@gmail.com	\N	2026-04-28 18:25:28.248391+00	2026-04-28 18:25:28.248391+00
220e56f8-64ec-47b1-94e2-124533da90fe	[��з�Ѭи�]		deleted_220e56f8@removed	\N	2026-05-07 18:44:01.533013+00	2026-05-07 19:04:46.554509+00
2e8c4a88-1b9f-4a6e-95ea-1bc64368b1b7	[��з�Ѭи�]		deleted_2e8c4a88@removed	\N	2026-05-08 08:20:05.890536+00	2026-05-08 17:25:15.373656+00
9b3beca9-5bd3-49ca-8ac6-8dbae289114f	[��з�Ѭи�]		deleted_9b3beca9@removed	\N	2026-05-08 08:20:04.376807+00	2026-05-08 17:25:17.691246+00
63cba73e-de8b-4df3-992d-602be35e2c62	[��з�Ѭи�]		deleted_63cba73e@removed	\N	2026-05-07 19:10:14.217909+00	2026-05-08 17:25:19.907088+00
a93c16c8-abed-48b1-b46a-5248983d149c	[��з�Ѭи�]		deleted_a93c16c8@removed	\N	2026-05-07 19:10:13.395265+00	2026-05-08 17:25:21.911687+00
caf137d3-2747-4871-af7b-c3e12fc1ed73	�еан	Ð’Ð°ÑÐ¸Ð»ÐµÐ²	dean.vasilev@pgi-varna.com	\N	2026-05-09 11:27:33.642372+00	2026-05-09 11:27:33.642372+00
871d6753-75a2-4337-8634-59b358515198	�aѬасимиѬа	Ð’ÐµÐ»Ð¸ÐºÐ¾Ð²Ð°	krasimira.velikova@pgi-varna.com	\N	2026-05-09 11:28:17.722899+00	2026-05-09 11:28:17.722899+00
a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	Силвия	Ð ÑƒÑÐµÐ²Ð°	silvia.ruseva@pgi-varna.com	\N	2026-05-09 11:29:12.17233+00	2026-05-09 11:29:12.17233+00
468aa2df-fbab-4528-8b78-022aa90a367d	�"оана	Ð¡Ñ‚Ð°Ð½Ñ‡ÐµÐ²Ð°	yoana.baeva@pgi-varna.com	\N	2026-05-09 11:29:56.676482+00	2026-05-09 11:29:56.676482+00
9d3617cc-b602-422f-9846-a051964d708f	Све�лана	ÐŸÐµÑ‚ÐºÐ¾Ð²Ð°	svetlana.petkova@pgi-varna.com	\N	2026-05-09 11:30:34.258699+00	2026-05-09 11:30:34.258699+00
3a8f8858-d586-4d30-adf4-6a6af4cfd12a	�е�иѬ	ÐÐ¸ÐºÐ¾Ð²	zefir.nikov@pgi-varna.com	\N	2026-05-09 11:31:09.501113+00	2026-05-09 11:31:09.501113+00
1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	�ален�ина	ÐšÐ°ÑÑŠÑ€Ð¾Ð²Ð°	valentina.kasarova@pgi-varna.com	\N	2026-05-09 11:31:47.555161+00	2026-05-09 11:31:47.555161+00
7d11af96-8b2a-4fd7-a334-17631d54d810	Анелия	Ð¡Ñ‚Ð¾ÑÐ½Ð¾Ð²Ð°	anelia.stoianova@pgi-varna.com	\N	2026-05-09 11:32:30.218861+00	2026-05-09 11:32:30.218861+00
228ae309-5819-4832-8f88-ada492696d5b	Аглика	Ð”Ð¶ÐµÐ»ÐµÐ¿Ð¾Ð²Ð°	aglika.dzhelepova@pgi-varna.com	\N	2026-05-09 11:33:07.875124+00	2026-05-09 11:33:07.875124+00
80957de6-bf2b-49c1-9665-4275d4274b5f	�aиѬил	ÐšÐ¾ÑÑ‚Ð°Ð´Ð¸Ð½Ð¾Ð²	kiril.kostadinov@pgi-varna.com	\N	2026-05-09 11:33:41.216152+00	2026-05-09 11:33:41.216152+00
cec4f110-4127-4f08-9352-43aba5d23ba2	АлександѬина	ÐÑÐ¿Ð°Ñ€ÑƒÑ…Ð¾Ð²Ð°	aleksandrina.asparuhova@pgi-varna.com	\N	2026-05-09 11:34:32.021765+00	2026-05-09 11:34:32.021765+00
fa261d69-bb62-4e9b-85e6-a6124a2e3802	�SаѬия	Ð”Ð¸Ð¼Ð¸Ñ‚Ñ€Ð¾Ð²Ð°	maria.dimitrova@pgi-varna.com	\N	2026-05-10 17:19:38.485034+00	2026-05-10 17:19:38.485034+00
9276b966-5be0-4721-8d12-fc25a9dab1db	Надежда	Ð˜Ð²Ð°Ð½Ð¾Ð²Ð°	nadezhda.ivanova@pgi-varna.com	\N	2026-05-10 17:20:35.198815+00	2026-05-10 17:20:35.198815+00
d8a6af85-ae1d-4c77-8150-b6248bc8bdb8	На�алия	ÐŸÐ°Ñ‡ÐµÐ²Ð°	nataliya.pacheva@pgi-varna.com	\N	2026-05-10 17:21:04.120862+00	2026-05-10 17:21:04.120862+00
22e0bc1d-d37e-4697-8165-15b0ea4395da	[��з�Ѭи�]		svile.denev@pgi-varna.com	\N	2026-05-09 17:52:02.226422+00	2026-05-09 19:26:03.038228+00
2961e9a0-7d3b-4470-a03e-d5570f6f34bc	[��з�Ѭи�]		sliven.denev@pgi-varna.com	\N	2026-05-09 19:26:26.771403+00	2026-05-09 19:27:02.330565+00
98b78c0b-7c84-40e9-89a9-e3d5be663124	�Sђ	Ð¡Ð°Ð¹Ð±Ðµ	mumun@gmail.com	\N	2026-04-28 18:40:12.875039+00	2026-05-09 19:47:39.202717+00
5a5eaa7e-0491-43f6-894e-5185af3d0278	��велина	Ð’ÑŠÐ»ÐºÐ¾Ð²Ð°	ivelina.valkova@pgi-varna.com	\N	2026-05-10 17:02:35.622807+00	2026-05-10 17:02:35.622807+00
c03c6bc7-94ed-4b78-95ca-a1c226cd8172	�xе�Ѭана	Ð¥Ð°Ð´Ð¶Ð¸Ñ‚Ð¾Ð´ÐµÐ²Ð°	petrana.hadzhitodeva@pgi-varna.com	\N	2026-05-10 17:03:34.969732+00	2026-05-10 17:03:34.969732+00
638fe9ee-3398-40ef-9abd-cdbaae86f80d	ХѬис�ина	Ð¢Ñ€Ð¸Ð½Ð´Ð°Ñ„ÐºÐ¾Ð²Ð°	hristina.trindafkova@pgi-varna.com	\N	2026-05-10 17:04:08.231848+00	2026-05-10 17:04:08.231848+00
03b355ed-0463-400a-89bc-981d9f0d4f9b	�SаѬ�ин	Ð“ÐµÐ¾Ñ€Ð³Ð¸ÐµÐ²	martin.georgiev@pgi-varna.com	\N	2026-05-10 17:05:09.696586+00	2026-05-10 17:05:09.696586+00
c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	А�анас	Ð¥Ñ€Ð¸ÑÑ‚Ð¾Ð²	atanas.hristov@pgi-varna.com	\N	2026-05-10 17:05:42.837529+00	2026-05-10 17:05:42.837529+00
393dc9f9-9952-465d-aca0-30a1669357a2	�анка	ÐŸÐ°Ð»Ð¸Ð¹ÑÐºÐ°	ganka.paliyska@pgi-varna.com	\N	2026-05-10 17:06:32.741631+00	2026-05-10 17:06:32.741631+00
d3301649-e6bf-4ecf-978c-75470ea696ce	�иана	Ð”Ð¸Ð¼Ð¸Ñ‚Ñ€Ð¾Ð²Ð°	diana.dimitrova@pgi-varna.com	\N	2026-05-10 17:07:04.587667+00	2026-05-10 17:07:04.587667+00
e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	�ияна	ÐŸÐµÑ‚Ñ€Ð¾Ð²Ð°	diyana.petrova@pgi-varna.com	\N	2026-05-10 17:07:45.320477+00	2026-05-10 17:07:45.320477+00
ef44461c-c577-4995-a551-342c7826d699	��вайло	ÐœÑƒÑÐµÐ²	ivaylo.musev@pgi-varna.com	\N	2026-05-10 17:08:18.876484+00	2026-05-10 17:08:18.876484+00
247f9712-be2f-4180-bff7-cfecb26235ef	Ангелина	Ð˜Ð»ÐµÐ²Ð°	angelina.ileva-todorova@pgi-varna.com	\N	2026-05-10 17:09:44.999825+00	2026-05-10 17:09:44.999825+00
6978c227-d3b0-4417-85bc-87cbaf854886	Ани�а	Ð”Ð¸Ð¼Ð¸Ñ‚Ñ€Ð¾Ð²Ð°	anita.dimitrova@pgi-varna.com	\N	2026-05-10 17:10:19.160982+00	2026-05-10 17:10:19.160982+00
d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	�огдана	Ð Ð°Ð´ÐµÐ²Ð°	bogdana.radeva@pgi-varna.com	\N	2026-05-10 17:10:48.928081+00	2026-05-10 17:10:48.928081+00
5c7130e8-d94c-45be-8f40-bd9aa10df333	�енислава	Ð–ÐµÐºÐ¾Ð²Ð°	venislava.jekova@pgi-varna.com	\N	2026-05-10 17:11:31.627199+00	2026-05-10 17:11:31.627199+00
5bd9c61b-298b-4eda-a941-ea9236c44868	�иоле�а	ÐšÑ€ÑŠÑÑ‚ÐµÐ²Ð°	violeta.krasteva@pgi-varna.com	\N	2026-05-10 17:12:08.956977+00	2026-05-10 17:12:08.956977+00
6c1f838b-7293-4899-b506-780737021f0a	�ияна	Ð”ÑÐ½ÐºÐ¾Ð²Ð°-Ð¡Ð¸Ð²Ð¾Ð²Ð°	diyana.dyankova@pgi-varna.com	\N	2026-05-10 17:13:05.132203+00	2026-05-10 17:13:05.132203+00
abcb78a2-bf68-4647-833f-8a24b5ca71ca	�онка	ÐšÐ°Ð½Ð´Ð°Ñ…ÐµÑ€Ð¾Ð²Ð°	donka.kandaherova@pgi-varna.com	\N	2026-05-10 17:13:42.644598+00	2026-05-10 17:13:42.644598+00
9b0b6a86-e3df-4ff5-ba37-c0d6f706dae2	�ивко	Ð“Ð¾ÑÐ¿Ð¾Ð´Ð¸Ð½Ð¾Ð²	zhivko.gospodinov@pgi-varna.com	\N	2026-05-10 17:14:15.881394+00	2026-05-10 17:14:15.881394+00
0ce08bc6-5c21-429c-b9a5-2a901a6c0ee8	��валина	Ð¡Ñ‚Ð°Ð¹ÐºÐ¾Ð²Ð°	ivalina.staykova@pgi-varna.com	\N	2026-05-10 17:14:50.346377+00	2026-05-10 17:14:50.346377+00
f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	��велина	Ð•Ð½Ñ‡ÐµÐ²Ð°	ivelina.encheva@pgi-varna.com	\N	2026-05-10 17:15:20.367725+00	2026-05-10 17:15:20.367725+00
4288a7c8-6dd3-45b0-85f8-62eeb18ffbc4	��велина	ÐšÐ°Ñ€Ð°Ð°Ð½Ð³ÐµÐ»Ð¾Ð²Ð°	ivelina.karaangelova@pgi-varna.com	\N	2026-05-10 17:15:54.726026+00	2026-05-10 17:15:54.726026+00
ad3e5330-529f-4119-910e-97b80a058560	��велина	Ð§ÑƒÑ‡Ð°Ñ€ÐºÐ¾Ð²Ð°-ÐŸÐ¸Ð³Ð¾Ð²Ð°	ivelina.chucharkova@pgi-varna.com	\N	2026-05-10 17:16:39.075203+00	2026-05-10 17:16:39.075203+00
1b449e92-0c33-4a2b-8571-f71b355c5a6f	��велина	Ð˜Ð²Ð°Ð½Ð¾Ð²Ð°	ivelina.ivanova@pgi-varna.com	\N	2026-05-10 17:17:12.493391+00	2026-05-10 17:17:12.493391+00
c499b997-82ee-4b8a-84c1-75bccdfd6222	��глика	ÐŸÐ°Ñ€ÑƒÑˆÐµÐ²Ð°	iglika.parusheva@pgi-varna.com	\N	2026-05-10 17:17:45.452586+00	2026-05-10 17:17:45.452586+00
a165853c-8ffb-4152-931e-4bb58650bbf6	��Ѭена	ÐœÐ¸Ñ…Ð¾Ð²Ð°	irena.mihova@pgi-varna.com	\N	2026-05-10 17:18:16.262433+00	2026-05-10 17:18:16.262433+00
8afd904f-bde4-487d-8b44-2b100bd8b5ca	�aѬасимиѬа	Ð¡Ñ‚Ð°Ð½Ñ‡ÐµÐ²Ð°	krasimira.stancheva@pgi-varna.com	\N	2026-05-10 17:18:50.462567+00	2026-05-10 17:18:50.462567+00
619e5ade-a9bc-4a3b-be71-911c6116ad38	Николинка	Ð”Ð¸Ð¼Ð¸Ñ‚Ñ€Ð¾Ð²Ð°-ÐšÐ¾Ð¶ÑƒÑ…Ð°Ñ€Ð¾Ð²Ð°	nikolinka.kozhuharova@pgi-varna.com	\N	2026-05-10 17:21:38.217056+00	2026-05-10 17:21:38.217056+00
189cd9fc-f716-4fb9-84eb-60f8dedc9927	Нина	Ð’ÑŠÐ»Ñ‡ÐµÐ²Ð°	nina.valcheva@pgi-varna.com	\N	2026-05-10 17:22:10.272341+00	2026-05-10 17:22:10.272341+00
67353d39-3b94-49e4-8e42-3a0aeb555685	�xламена	ÐšÐ¾ÑÑ‚Ð°Ð´Ð¸Ð½Ð¾Ð²Ð°-Ð˜Ð²Ð°Ð½Ð¾Ð²Ð°	plamena.kostadinova@pgi-varna.com	\N	2026-05-10 17:22:48.749793+00	2026-05-10 17:22:48.749793+00
92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	Радина	Ð˜Ð²Ð°Ð½Ð¾Ð²Ð°	radina.ivanova@pgi-varna.com	\N	2026-05-10 17:23:15.889038+00	2026-05-10 17:23:15.889038+00
793c9ca6-2422-43b3-ae42-0d650f032ea7	Све�лана	Ð“Ð°Ð»Ð°ÐºÑ‚Ð¸Ð¾Ð½Ð¾Ð²Ð°	svetlana.galaktionova@pgi-varna.com	\N	2026-05-10 17:23:55.043261+00	2026-05-10 17:23:55.043261+00
9d52f768-53ee-4eef-855f-6ce3564f2f12	Све�ослав	ÐœÐ°Ñ€Ð¸Ð½Ð¾Ð²	svetoslav.marinov@pgi-varna.com	\N	2026-05-10 17:24:23.753675+00	2026-05-10 17:24:23.753675+00
bed48b25-7f81-4eb8-b3d4-d75ba9aceed9	СевеѬина	Ð‘Ð¾Ñ€Ð¸ÑÐ¾Ð²Ð°	severina.borisova@pgi-varna.com	\N	2026-05-10 17:24:53.097635+00	2026-05-10 17:24:53.097635+00
5ef97d4b-96f9-496b-af6b-db6106c6c23f	Силвия	Ð™Ð¾Ñ€Ð´Ð°Ð½Ð¾Ð²Ð°	silvia.yordanova@pgi-varna.com	\N	2026-05-10 17:25:27.179905+00	2026-05-10 17:25:27.179905+00
6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	Славейка	ÐœÐ°Ð·Ð½ÐµÐ²Ð°-Ð¡Ð¿Ð¸Ñ€Ð¸Ð´Ð¾Ð½Ð¾Ð²Ð°	slaveika.mazneva@pgi-varna.com	\N	2026-05-10 17:26:08.040906+00	2026-05-10 17:26:08.040906+00
2ee31754-55bb-4cdf-8347-e311858e816c	Славка	Ð˜Ð»Ð¸ÐµÐ²Ð°	slavka.ilieva@pgi-varna.com	\N	2026-05-10 17:26:32.398071+00	2026-05-10 17:26:32.398071+00
78cceb6f-e4ca-4848-b842-bde64d286416	Соня	ÐŸÐµÐ¹Ñ‡ÐµÐ²Ð°	sonya.peycheva@pgi-varna.com	\N	2026-05-10 17:27:03.249531+00	2026-05-10 17:27:03.249531+00
9fc4d0b7-b409-4e58-9679-d16a809ff257	С�ойна	Ð˜Ð»Ð¸ÐµÐ²Ð°	stoina.ilieva@pgi-varna.com	\N	2026-05-10 17:27:35.698562+00	2026-05-10 17:27:35.698562+00
f25fb2d6-b95a-4747-bfa5-44204da1d38c	ХѬис�ина	ÐŸÐ°Ð½Ð°Ð¹Ð¾Ñ‚Ð¾Ð²Ð°	hristina.panayotova@pgi-varna.com	\N	2026-05-10 17:28:07.080603+00	2026-05-10 17:28:07.080603+00
75027e60-07b9-4999-a54e-a83fa794d97b	Цве�елина	ÐÐ¸ÐºÐ¾Ð»Ð¾Ð²Ð°	tsvetelina.nikolova@pgi-varna.com	\N	2026-05-10 17:28:34.696281+00	2026-05-10 17:28:34.696281+00
f677a0bb-f33b-42f6-b031-424298ede98d	Юлияна	ÐÐµÐ´ÐµÐ»Ñ‡ÐµÐ²Ð°	yuliyana.nedelcheva@pgi-varna.com	\N	2026-05-10 17:29:04.594357+00	2026-05-10 17:29:04.594357+00
75809934-e2ba-4825-a02a-1e0b3d4e2d94	Яна	ÐÐ¸ÐºÐ¾Ð»Ð¾Ð²Ð°	yana.nikolova@pgi-varna.com	\N	2026-05-10 17:29:39.875311+00	2026-05-10 17:29:39.875311+00
ba5eab41-8718-41c6-aa3b-1b480663bb12	�aоѬнелия	Ð˜Ð²Ð°Ð½Ð¾Ð²Ð°	kornelia.ivanova@pgi-varna.com	\N	2026-05-10 17:33:14.52969+00	2026-05-10 17:33:14.52969+00
5b9482ab-6fa4-40b6-960a-a1b58e43ba45	�aѬемена	Ð¥Ð°Ñ€Ð¸Ð·Ð°Ð½Ð¾Ð²Ð°	kremena.harizanova@pgi-varna.com	\N	2026-05-10 17:33:43.492379+00	2026-05-10 17:33:43.492379+00
5a55b8dd-ef3c-409d-bfce-78993bf72f5b	�иоле�а	Ð¡ÑŠÐµÐ²Ð°	violeta.syeva@pgi-varna.com	\N	2026-05-10 17:37:41.350912+00	2026-05-10 17:37:41.350912+00
2f4974ff-e337-4876-b3fc-ae22dacb51f3	Свилен	Ð”ÐµÐ½ÐµÐ²	svilen.denev@pgi-varna.com	\N	2026-05-08 18:26:03.809532+00	2026-05-10 18:32:16.922053+00
\.
--
-- Data for Name: remarks; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.remarks (id, student_id, teacher_id, subject_id, lesson_id, remark_type, text, date, created_at) FROM stdin;
15420ba3-fc28-4b3b-8763-f41c9f11f642	ff2f431f-9c9c-472c-b0dc-3c702fda5701	98b78c0b-7c84-40e9-89a9-e3d5be663124	65a72256-b6bb-4ff3-9429-56ed4a624ce6	1f84c3e5-25e4-49e7-a9c4-134766b053d5	praise	3	2026-05-06	2026-05-06 17:04:20.332145+00
3ac0f182-2e57-4ebb-b5b5-53f1b6c40b80	9de540c3-e075-4298-8b11-ab905fe95afd	98b78c0b-7c84-40e9-89a9-e3d5be663124	\N	\N	praise	ÐµÐ¼Ð¸Ð»	2026-04-30	2026-04-30 18:56:24.176627+00
9221bc19-689f-4439-bc21-756e0ea23a76	9de540c3-e075-4298-8b11-ab905fe95afd	98b78c0b-7c84-40e9-89a9-e3d5be663124	\N	\N	warning	Ð•Ð¼Ð¸Ð» ÑÐµ Ð½Ð°ÑÑ€Ð° Ð½Ð° Ð·Ð°Ð´Ð½Ð¸ÑÑ‚ Ñ‡Ð¸Ð½	2026-05-05	2026-05-05 18:17:24.440646+00
\.
--
-- Data for Name: schedule; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.schedule (id, class_id, subject_id, teacher_id, day_of_week, period, room, start_time, end_time) FROM stdin;
2c12c200-07be-4cd5-897a-42086822c11c	0da6515c-76a5-4e88-9be6-95285765b6b5	845e7141-0ab4-4a45-8335-3221b23662d1	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	1	6	{"type":"group","g1room":"313","g2sid":"845e7141-0ab4-4a45-8335-3221b23662d1","g2tid":"2f4974ff-e337-4876-b3fc-ae22dacb51f3","g2room":"401","_si":7}	\N	\N
618a2a79-42c4-4984-b291-0c3eaa090213	0da6515c-76a5-4e88-9be6-95285765b6b5	8fcb18b8-7e3b-4677-9374-127079f920ca	2f4974ff-e337-4876-b3fc-ae22dacb51f3	3	7	{"type":"group","g1room":"311","g2sid":"35f4008f-2184-4da4-bcbe-4e3708b9cdff","g2tid":"cec4f110-4127-4f08-9352-43aba5d23ba2","g2room":"407","_si":8}	\N	\N
3b581c08-3bed-4c25-a030-d0684744066f	0da6515c-76a5-4e88-9be6-95285765b6b5	e1f7bd4b-2d5e-4cb6-9ecc-4895eb522712	2f4974ff-e337-4876-b3fc-ae22dacb51f3	3	5	{"type":"group","g1room":"401","g2sid":"a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d","g2tid":"caf137d3-2747-4871-af7b-c3e12fc1ed73","g2room":"311","_si":6}	\N	\N
664e063c-4076-422b-806d-30b168389627	5c77b60d-c17a-4920-8637-3351995f5656	645a114b-23c4-45c0-a0e5-0837dd9a6c00	29e98a3c-b796-43c7-ad4c-2ff2b0cf325f	1	3	202	\N	\N
617fffd8-51ad-4ca2-8712-d0a1ed718da8	0da6515c-76a5-4e88-9be6-95285765b6b5	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	caf137d3-2747-4871-af7b-c3e12fc1ed73	3	3	{"type":"group","g1room":"311","g2sid":"5a3ded33-9f56-4782-807a-c28946324150","g2tid":"2f4974ff-e337-4876-b3fc-ae22dacb51f3","g2room":"407","_si":4}	\N	\N
ad2075e2-b239-4678-a621-08e9abc4513c	0da6515c-76a5-4e88-9be6-95285765b6b5	8900d5a9-54b2-40a2-9f3f-cce625a528ee	9d3617cc-b602-422f-9846-a051964d708f	3	1	{"_si":2,"_r":"306"}	\N	\N
62621f34-61fd-4b4a-897a-a26ced6d42c9	0da6515c-76a5-4e88-9be6-95285765b6b5	786b49a1-f261-4559-b24a-b49f738448c9	7d11af96-8b2a-4fd7-a334-17631d54d810	4	1	{"_si":2,"_r":"308"}	\N	\N
21750df9-31d8-4d97-966f-5b7650ae078e	0da6515c-76a5-4e88-9be6-95285765b6b5	d3baa782-8463-4fe3-94e1-cd1f4bceb782	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	4	2	{"_si":3,"_r":"Ð¤Ð¡1"}	\N	\N
c64b191b-b72c-4132-8f00-21ce93d3e09f	0da6515c-76a5-4e88-9be6-95285765b6b5	8fcb18b8-7e3b-4677-9374-127079f920ca	2f4974ff-e337-4876-b3fc-ae22dacb51f3	4	3	{"type":"group","g1room":"208","g2sid":"215e1769-5630-4666-b995-73ef007f0470","g2tid":"a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4","g2room":"407","_si":4}	\N	\N
08989be8-7b9f-4bb5-bc35-dfbbe8aa0d85	0da6515c-76a5-4e88-9be6-95285765b6b5	2ee1d523-196c-4aae-ba27-399aee8ea20a	7d11af96-8b2a-4fd7-a334-17631d54d810	4	4	{"type":"group","g1room":"413","g2sid":"35f4008f-2184-4da4-bcbe-4e3708b9cdff","g2tid":"cec4f110-4127-4f08-9352-43aba5d23ba2","g2room":"207","_si":5}	\N	\N
e8020fab-6e29-4442-a9c9-eb9dd6643991	0da6515c-76a5-4e88-9be6-95285765b6b5	025b7098-ec6a-44b4-82ad-4f61beaaa60b	468aa2df-fbab-4528-8b78-022aa90a367d	1	4	{"_si":5,"_r":"404"}	\N	\N
0d62cb78-e4ec-4766-9f85-3c22fee5c6b3	0da6515c-76a5-4e88-9be6-95285765b6b5	645a114b-23c4-45c0-a0e5-0837dd9a6c00	871d6753-75a2-4337-8634-59b358515198	1	2	{"_si":3,"_r":"203"}	\N	\N
9b3dee63-b7c7-45d5-bb71-b16b73baf02f	0da6515c-76a5-4e88-9be6-95285765b6b5	f299f552-6732-49fa-81bf-d933096b0940	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	4	7	{"_si":8,"_r":"205"}	\N	\N
5a77cdb2-2a4f-4305-b986-82918c17fc65	0da6515c-76a5-4e88-9be6-95285765b6b5	d66dc7a6-7d07-4345-9f9d-8f6fd171a215	228ae309-5819-4832-8f88-ada492696d5b	4	5	{"type":"group","g1room":"413","g2sid":"e1f7bd4b-2d5e-4cb6-9ecc-4895eb522712","g2tid":"2f4974ff-e337-4876-b3fc-ae22dacb51f3","g2room":"208","_si":6}	\N	\N
544e85f8-b5a9-4988-8a14-3b008fff95e1	0da6515c-76a5-4e88-9be6-95285765b6b5	d66dc7a6-7d07-4345-9f9d-8f6fd171a215	228ae309-5819-4832-8f88-ada492696d5b	4	6	{"type":"group","g1room":"413","g2sid":"2ee1d523-196c-4aae-ba27-399aee8ea20a","g2tid":"7d11af96-8b2a-4fd7-a334-17631d54d810","g2room":"207","_si":7}	\N	\N
5326d41a-b45e-453a-ac40-e41d039913c0	0da6515c-76a5-4e88-9be6-95285765b6b5	fa2ef026-ac3c-455c-943f-566e962ed647	80957de6-bf2b-49c1-9665-4275d4274b5f	5	1	{"_si":2,"_r":"302"}	\N	\N
07251576-8000-4006-9ae1-e104aafeb3c1	0da6515c-76a5-4e88-9be6-95285765b6b5	5a3ded33-9f56-4782-807a-c28946324150	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	5	2	{"type":"group","g1room":"308","g2sid":"8fcb18b8-7e3b-4677-9374-127079f920ca","g2tid":"2f4974ff-e337-4876-b3fc-ae22dacb51f3","g2room":"401","_si":3}	\N	\N
5c70a789-5e32-417d-aca5-6b9d5637c496	0da6515c-76a5-4e88-9be6-95285765b6b5	5a3ded33-9f56-4782-807a-c28946324150	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	5	3	{"type":"group","g1room":"308","g2sid":"8fcb18b8-7e3b-4677-9374-127079f920ca","g2tid":"2f4974ff-e337-4876-b3fc-ae22dacb51f3","g2room":"401","_si":4}	\N	\N
2f5ed9a8-60c9-4740-857e-b33860c13462	0da6515c-76a5-4e88-9be6-95285765b6b5	b3523f8f-b9a6-46eb-a2bd-f413e45e0ff6	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	1	5	{"_si":4,"_r":"308"}	\N	\N
097094f9-7020-4deb-b645-c61f80e09a2e	0da6515c-76a5-4e88-9be6-95285765b6b5	4e6e935d-b65b-46f1-9249-41daed1b9098	871d6753-75a2-4337-8634-59b358515198	1	7	{"_si":6,"_r":"203"}	\N	\N
a0ddcf4c-7818-40e1-8a75-0a2c50d19cd4	0da6515c-76a5-4e88-9be6-95285765b6b5	8fcb18b8-7e3b-4677-9374-127079f920ca	228ae309-5819-4832-8f88-ada492696d5b	5	4	{"type":"group","g1room":"413","g2sid":"d66dc7a6-7d07-4345-9f9d-8f6fd171a215","g2tid":"cec4f110-4127-4f08-9352-43aba5d23ba2","g2room":"407","_si":5}	\N	\N
e0f94873-268f-4ff5-b64e-b660a9bdcfb2	0da6515c-76a5-4e88-9be6-95285765b6b5	35f4008f-2184-4da4-bcbe-4e3708b9cdff	228ae309-5819-4832-8f88-ada492696d5b	5	5	{"type":"group","g1room":"413","g2sid":"d66dc7a6-7d07-4345-9f9d-8f6fd171a215","g2tid":"cec4f110-4127-4f08-9352-43aba5d23ba2","g2room":"407","_si":6}	\N	\N
5c93578b-43b6-4ccb-90df-0d40d3a7ea66	0da6515c-76a5-4e88-9be6-95285765b6b5	645a114b-23c4-45c0-a0e5-0837dd9a6c00	871d6753-75a2-4337-8634-59b358515198	5	6	{"_si":7,"_r":"203"}	\N	\N
d4ae27ee-b468-4217-ae8a-d10bac6630ce	0da6515c-76a5-4e88-9be6-95285765b6b5	845e7141-0ab4-4a45-8335-3221b23662d1	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	1	9	{"type":"group","g1room":"313","g2sid":"845e7141-0ab4-4a45-8335-3221b23662d1","g2tid":"2f4974ff-e337-4876-b3fc-ae22dacb51f3","g2room":"401","_si":8}	\N	\N
cbef3cfd-3180-4437-930f-425f7ecc9d3d	0da6515c-76a5-4e88-9be6-95285765b6b5	8900d5a9-54b2-40a2-9f3f-cce625a528ee	9d3617cc-b602-422f-9846-a051964d708f	2	3	{"_si":2,"_r":"305"}	\N	\N
f834f0c0-bb57-41ef-bb55-de0795138ec9	0da6515c-76a5-4e88-9be6-95285765b6b5	d3baa782-8463-4fe3-94e1-cd1f4bceb782	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	2	4	{"_si":3,"_r":"Ð¡ÐŸ (Ð•Ñ‚Ð°Ð¶ 1)"}	\N	\N
2af9094f-f48d-46ae-8aa8-b47ae299e6f7	0da6515c-76a5-4e88-9be6-95285765b6b5	025b7098-ec6a-44b4-82ad-4f61beaaa60b	468aa2df-fbab-4528-8b78-022aa90a367d	2	5	{"_si":4,"_r":"405"}	\N	\N
065872a9-6535-4402-9a53-fd08a906ad92	0da6515c-76a5-4e88-9be6-95285765b6b5	65a72256-b6bb-4ff3-9429-56ed4a624ce6	caf137d3-2747-4871-af7b-c3e12fc1ed73	2	6	{"_si":5,"_r":"311"}	\N	\N
71711467-403d-4a66-ac91-cf5e1859e565	0da6515c-76a5-4e88-9be6-95285765b6b5	65a72256-b6bb-4ff3-9429-56ed4a624ce6	caf137d3-2747-4871-af7b-c3e12fc1ed73	2	7	{"_si":6,"_r":"311"}	\N	\N
0d48df41-a19c-4ed0-82b3-8b44596fa7e1	0679d8f3-cf0b-41b3-a155-23003d46d4e0	b8fb61ef-eada-4879-af1a-e7880c4a60ee	5a5eaa7e-0491-43f6-894e-5185af3d0278	1	2	{"type":"group","g1room":"313","g2sid":"b8fb61ef-eada-4879-af1a-e7880c4a60ee","g2tid":"c03c6bc7-94ed-4b78-95ca-a1c226cd8172","g2room":"312","_si":3}	\N	\N
332f4b89-aa3c-44c0-86cd-d3246e80a9cb	0da6515c-76a5-4e88-9be6-95285765b6b5	645a114b-23c4-45c0-a0e5-0837dd9a6c00	871d6753-75a2-4337-8634-59b358515198	1	3	{"_si":2,"_r":"203"}	\N	\N
876821dd-af9d-48ea-b209-fb3f6ba5d810	0679d8f3-cf0b-41b3-a155-23003d46d4e0	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	5a55b8dd-ef3c-409d-bfce-78993bf72f5b	1	3	{"_si":4,"_r":"306"}	\N	\N
5f7212f0-4175-4e18-912b-9de07b2d9202	0da6515c-76a5-4e88-9be6-95285765b6b5	f299f552-6732-49fa-81bf-d933096b0940	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	2	8	{"_si":7,"_r":"206"}	\N	\N
2d17066f-6d34-4cdf-bcc5-7c2b53949eeb	0da6515c-76a5-4e88-9be6-95285765b6b5	c1db3583-fd26-46b7-83de-c7bad9e25c62	871d6753-75a2-4337-8634-59b358515198	2	9	{"_si":8,"_r":"203"}	\N	\N
034be02e-a20c-4c82-9bbf-c29008eaaf05	0da6515c-76a5-4e88-9be6-95285765b6b5	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	caf137d3-2747-4871-af7b-c3e12fc1ed73	3	4	{"type":"group","g1room":"311","g2sid":"5a3ded33-9f56-4782-807a-c28946324150","g2tid":"2f4974ff-e337-4876-b3fc-ae22dacb51f3","g2room":"407","_si":3}	\N	\N
7070e4f0-05a2-4941-b177-60cfbceb7802	0da6515c-76a5-4e88-9be6-95285765b6b5	215e1769-5630-4666-b995-73ef007f0470	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	3	6	{"type":"group","g1room":"401","g2sid":"a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d","g2tid":"caf137d3-2747-4871-af7b-c3e12fc1ed73","g2room":"311","_si":5}	\N	\N
60e58100-0f55-4366-8a6d-04cfdbd69136	0679d8f3-cf0b-41b3-a155-23003d46d4e0	26134ac2-6442-438f-9ca5-35033641d7ff	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	1	4	{"_si":5,"_r":"303"}	\N	\N
435f3843-9c5d-4a82-abba-8662367e9ff5	0679d8f3-cf0b-41b3-a155-23003d46d4e0	b28b1695-88ab-4c7f-8bdd-fc306ba814e8	638fe9ee-3398-40ef-9abd-cdbaae86f80d	2	4	{"_si":5,"_r":"403"}	\N	\N
381a03ca-bfbb-4dee-8714-c2240161d7d7	0679d8f3-cf0b-41b3-a155-23003d46d4e0	1e395270-3966-4eb2-87c7-7d4fd68343c4	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	1	5	{"_si":6,"_r":"309"}	\N	\N
eeb52169-fd50-4c5a-a062-8a6b32dffd81	0da6515c-76a5-4e88-9be6-95285765b6b5	750c27ea-0fd0-4e8b-b201-a5be7c02ed3f	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	1	1	{"_si":0,"_w":"even","_r":"Ð¤ÐšÐ¡ (Ð•Ñ‚Ð°Ð¶ 1)"}	\N	\N
4b67c62e-ee56-4baf-8e63-0d9696ebd62c	0da6515c-76a5-4e88-9be6-95285765b6b5	a7af1890-2f9d-43ca-8bc8-bed8d792f07d	2f4974ff-e337-4876-b3fc-ae22dacb51f3	3	8	{"_si":7,"_r":"311"}	\N	\N
0896be4e-322e-464e-a645-9c95668a2e2b	0da6515c-76a5-4e88-9be6-95285765b6b5	750c27ea-0fd0-4e8b-b201-a5be7c02ed3f	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	1	8	{"_si":1,"_w":"even","_r":"Ð¤ÐšÐ¡ (Ð•Ñ‚Ð°Ð¶ 1)"}	\N	\N
063fbc65-2f47-4d6b-8856-3bf157fa4aea	0679d8f3-cf0b-41b3-a155-23003d46d4e0	b8fb61ef-eada-4879-af1a-e7880c4a60ee	5a5eaa7e-0491-43f6-894e-5185af3d0278	1	1	{"type":"group","g1room":"313","g2sid":"b8fb61ef-eada-4879-af1a-e7880c4a60ee","g2tid":"c03c6bc7-94ed-4b78-95ca-a1c226cd8172","g2room":"312","_si":2}	\N	\N
a0914751-59ae-428c-b081-425b33e2cbd0	0679d8f3-cf0b-41b3-a155-23003d46d4e0	8900d5a9-54b2-40a2-9f3f-cce625a528ee	247f9712-be2f-4180-bff7-cfecb26235ef	1	6	{"_si":7,"_r":"304"}	\N	\N
61265314-2a45-44e4-b412-9b1a4d086d76	0679d8f3-cf0b-41b3-a155-23003d46d4e0	47db4b12-f520-4a04-8bff-eaff63890851	247f9712-be2f-4180-bff7-cfecb26235ef	1	7	{"_si":8,"_r":"304"}	\N	\N
3ab15b34-814f-4277-b86e-5dce20a6fdd5	0679d8f3-cf0b-41b3-a155-23003d46d4e0	8ecf7006-4bac-4c83-8b4a-02aa54854e37	a165853c-8ffb-4152-931e-4bb58650bbf6	2	1	{"_si":2,"_r":"209"}	\N	\N
e33281be-7f04-4c4c-8ef0-2db6c684eb9a	0679d8f3-cf0b-41b3-a155-23003d46d4e0	26134ac2-6442-438f-9ca5-35033641d7ff	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	2	2	{"_si":3,"_r":"303"}	\N	\N
e7a22426-a917-4430-b25f-43fbca17f572	0679d8f3-cf0b-41b3-a155-23003d46d4e0	9b1c642d-4d43-4a21-abb7-e669c69d09c1	9276b966-5be0-4721-8d12-fc25a9dab1db	2	3	{"_si":4,"_r":"409"}	\N	\N
51665548-72c7-4386-be01-5481706d991c	0679d8f3-cf0b-41b3-a155-23003d46d4e0	d3baa782-8463-4fe3-94e1-cd1f4bceb782	03b355ed-0463-400a-89bc-981d9f0d4f9b	2	5	{"_si":6,"_r":"Ð¤Ð¡1"}	\N	\N
dd2adfcd-a96a-4c92-b38b-709ff7673b5e	0679d8f3-cf0b-41b3-a155-23003d46d4e0	918592ab-f81e-4eaf-8e90-087e1c599f97	ef44461c-c577-4995-a551-342c7826d699	2	6	{"_si":7,"_r":"405"}	\N	\N
f92d51eb-2790-4a97-a706-07f23fa87b3b	0679d8f3-cf0b-41b3-a155-23003d46d4e0	c1db3583-fd26-46b7-83de-c7bad9e25c62	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	2	7	{"_si":8,"_r":"206"}	\N	\N
8291bdf0-5c77-47ca-b625-e1c1b3b5d1ae	0679d8f3-cf0b-41b3-a155-23003d46d4e0	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	5a55b8dd-ef3c-409d-bfce-78993bf72f5b	3	3	{"_si":2,"_r":"302"}	\N	\N
74987c77-d367-4ef4-88f5-dc855d51b7a5	0679d8f3-cf0b-41b3-a155-23003d46d4e0	8ecf7006-4bac-4c83-8b4a-02aa54854e37	a165853c-8ffb-4152-931e-4bb58650bbf6	3	4	{"_si":3,"_r":"209"}	\N	\N
d4e9bda0-46d1-432e-b94a-94e9b8acfcb4	0679d8f3-cf0b-41b3-a155-23003d46d4e0	326c3835-d097-4e39-a205-30b16b82a984	638fe9ee-3398-40ef-9abd-cdbaae86f80d	3	5	{"_si":4,"_r":"403"}	\N	\N
de6cbc4b-2daa-4aee-a529-053d6891a5bd	0679d8f3-cf0b-41b3-a155-23003d46d4e0	26134ac2-6442-438f-9ca5-35033641d7ff	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	3	6	{"_si":5,"_r":"303"}	\N	\N
0a04a40f-6a5b-400b-97ac-2ff68f02fe37	0679d8f3-cf0b-41b3-a155-23003d46d4e0	645a114b-23c4-45c0-a0e5-0837dd9a6c00	92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	3	7	{"_si":6,"_r":"303"}	\N	\N
ae246390-9f64-4cc5-8190-2cbe2b4f1724	0679d8f3-cf0b-41b3-a155-23003d46d4e0	9b1c642d-4d43-4a21-abb7-e669c69d09c1	9276b966-5be0-4721-8d12-fc25a9dab1db	3	8	{"_si":7,"_r":"409"}	\N	\N
d6272efa-352d-42c7-aeac-1584eff67d59	0679d8f3-cf0b-41b3-a155-23003d46d4e0	5c384e6a-2b3c-48e4-9361-6aebaddb1827	393dc9f9-9952-465d-aca0-30a1669357a2	3	9	{"_si":8,"_r":"405"}	\N	\N
6877aaf3-5a2a-4131-a913-734f20c85dcf	0679d8f3-cf0b-41b3-a155-23003d46d4e0	0e52bdb5-04f8-40de-80fd-80618c91424e	5a5eaa7e-0491-43f6-894e-5185af3d0278	4	2	{"type":"group","g1room":"313","g2sid":"0e52bdb5-04f8-40de-80fd-80618c91424e","g2tid":"c03c6bc7-94ed-4b78-95ca-a1c226cd8172","g2room":"312","_si":2}	\N	\N
b9b350c6-e93e-45c0-ad62-332aa7f5d8ef	0679d8f3-cf0b-41b3-a155-23003d46d4e0	5fbc7965-2dd2-4ab8-bb1a-34f5de39fca6	5a5eaa7e-0491-43f6-894e-5185af3d0278	4	3	{"type":"group","g1room":"313","g2sid":"5fbc7965-2dd2-4ab8-bb1a-34f5de39fca6","g2tid":"c03c6bc7-94ed-4b78-95ca-a1c226cd8172","g2room":"312","_si":3}	\N	\N
9bef8b96-fe8e-47a0-8874-83e09ab2bf29	0679d8f3-cf0b-41b3-a155-23003d46d4e0	d3baa782-8463-4fe3-94e1-cd1f4bceb782	03b355ed-0463-400a-89bc-981d9f0d4f9b	4	4	{"_si":4,"_r":"Ð¡Ð¿1"}	\N	\N
53ed032a-ea29-4081-bc10-fd9b94362cb7	0679d8f3-cf0b-41b3-a155-23003d46d4e0	8900d5a9-54b2-40a2-9f3f-cce625a528ee	247f9712-be2f-4180-bff7-cfecb26235ef	4	5	{"_si":5,"_r":"306"}	\N	\N
4d8818a6-3abc-4c1a-9ab9-2f6bdbe7eb48	0679d8f3-cf0b-41b3-a155-23003d46d4e0	1e395270-3966-4eb2-87c7-7d4fd68343c4	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	4	6	{"_si":6,"_r":"309"}	\N	\N
eb6dad8e-92ef-430d-ba3b-dcd2560d08de	0679d8f3-cf0b-41b3-a155-23003d46d4e0	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	4	7	{"_si":7,"_r":"205"}	\N	\N
863734ca-20c2-4bbc-b377-00012c615e3f	0679d8f3-cf0b-41b3-a155-23003d46d4e0	645a114b-23c4-45c0-a0e5-0837dd9a6c00	92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	5	1	{"_si":2,"_r":"203"}	\N	\N
bd19d4a9-b95b-484a-9a49-69257b26473c	0679d8f3-cf0b-41b3-a155-23003d46d4e0	645a114b-23c4-45c0-a0e5-0837dd9a6c00	92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	5	2	{"_si":3,"_r":"203"}	\N	\N
5930a3de-83d4-45c7-a3a9-be3358777dce	0679d8f3-cf0b-41b3-a155-23003d46d4e0	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	5a55b8dd-ef3c-409d-bfce-78993bf72f5b	5	3	{"_si":4,"_r":"301"}	\N	\N
08ef533d-0eda-4bf7-adc6-1032ab594e8f	0679d8f3-cf0b-41b3-a155-23003d46d4e0	025b7098-ec6a-44b4-82ad-4f61beaaa60b	468aa2df-fbab-4528-8b78-022aa90a367d	5	4	{"_si":5,"_r":"306"}	\N	\N
54aac8ee-da5e-4c1a-89f8-6c27422fa660	0679d8f3-cf0b-41b3-a155-23003d46d4e0	4e6e935d-b65b-46f1-9249-41daed1b9098	92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	5	5	{"_si":6,"_r":"303"}	\N	\N
8cbe09fe-deb6-4da6-b6e0-d09c3eac9c54	0679d8f3-cf0b-41b3-a155-23003d46d4e0	5c384e6a-2b3c-48e4-9361-6aebaddb1827	393dc9f9-9952-465d-aca0-30a1669357a2	5	7	{"_si":8,"_r":"209"}	\N	\N
22a913b8-11c6-4732-b713-e49be6352f32	0679d8f3-cf0b-41b3-a155-23003d46d4e0	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	5	6	{"_si":7,"_r":"202"}	\N	\N
b0808e4f-3af8-411d-968a-40fca32b91ab	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	1	4	{"_si":4,"_r":"406"}	\N	\N
8eda876b-6e16-4ad8-a299-9bc7b965ce00	6767bf50-d062-490e-ad9c-d2c509897f06	d3baa782-8463-4fe3-94e1-cd1f4bceb782	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	1	2	{"_si":2,"_r":"Ð¡Ð¿1"}	\N	\N
cdf2ed75-3708-4f14-b672-f993c30e8a4f	6767bf50-d062-490e-ad9c-d2c509897f06	7e8cbcce-a249-4712-9998-686db7dde626	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	1	1	{"_si":1,"_r":"Ð¡Ð¿1"}	\N	\N
00f616a6-28c9-4ac7-904d-1c27aa7be44f	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	1	3	{"_si":3,"_r":"406"}	\N	\N
bb0c6241-93cb-447a-b975-54beaaf4eb6e	6767bf50-d062-490e-ad9c-d2c509897f06	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	1	6	{"_si":6,"_r":"404"}	\N	\N
949ef189-ccb0-4d4d-b2ca-04affcd0c87f	6767bf50-d062-490e-ad9c-d2c509897f06	5c384e6a-2b3c-48e4-9361-6aebaddb1827	393dc9f9-9952-465d-aca0-30a1669357a2	1	7	{"_si":7,"_r":"305"}	\N	\N
12a68932-94e1-41fd-b516-e9b1eb1f8d0a	6767bf50-d062-490e-ad9c-d2c509897f06	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	2ee31754-55bb-4cdf-8347-e311858e816c	1	8	{"_si":8,"_r":"302"}	\N	\N
e42c3225-6fa8-43fc-a3a1-3d22e5799835	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	2	1	{"_si":2,"_r":"205"}	\N	\N
132a8c87-2618-4a00-9105-29c2f658521b	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	2	2	{"_si":3,"_r":"205"}	\N	\N
58d6b1bd-47d2-43b6-9d16-85f575926d0e	6767bf50-d062-490e-ad9c-d2c509897f06	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	2	3	{"_si":4,"_r":"304"}	\N	\N
220160f7-e480-4151-a6d3-6a4aa832e68a	6767bf50-d062-490e-ad9c-d2c509897f06	9b1c642d-4d43-4a21-abb7-e669c69d09c1	9276b966-5be0-4721-8d12-fc25a9dab1db	2	4	{"_si":5,"_r":"409"}	\N	\N
3ba62789-8a88-4df0-a89c-761f8511669b	6767bf50-d062-490e-ad9c-d2c509897f06	1e395270-3966-4eb2-87c7-7d4fd68343c4	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	2	5	{"_si":6,"_r":"309"}	\N	\N
786d571b-eadb-4d3f-b77b-3038eb2d2cb0	6767bf50-d062-490e-ad9c-d2c509897f06	d3baa782-8463-4fe3-94e1-cd1f4bceb782	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	2	6	{"_si":7,"_r":"Ð¤Ð¡1"}	\N	\N
129fc03f-e92d-4899-88f6-7d2a97866c57	6767bf50-d062-490e-ad9c-d2c509897f06	c1db3583-fd26-46b7-83de-c7bad9e25c62	9d52f768-53ee-4eef-855f-6ce3564f2f12	2	7	{"_si":8,"_r":"412"}	\N	\N
e243555e-bce4-4b75-bd92-5477a0d2a3bb	6767bf50-d062-490e-ad9c-d2c509897f06	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	3	1	{"_si":2,"_r":"404"}	\N	\N
f2ee2469-8bbf-4da9-8622-0681ef147b59	6767bf50-d062-490e-ad9c-d2c509897f06	918592ab-f81e-4eaf-8e90-087e1c599f97	d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	3	2	{"_si":3,"_r":"406"}	\N	\N
9503ad09-062c-4182-bfff-55b4b5d345e8	6767bf50-d062-490e-ad9c-d2c509897f06	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	3	3	{"_si":4,"_r":"202"}	\N	\N
85f6f542-84ee-41ce-9661-b5c194c1fea0	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	1	5	{"_si":5,"_r":"406"}	\N	\N
cc9269f2-ddf4-4689-ba2e-6d6b1e29160d	6767bf50-d062-490e-ad9c-d2c509897f06	a950de6f-4c1c-42c6-ac82-03b517212659	f25fb2d6-b95a-4747-bfa5-44204da1d38c	3	4	{"_si":5,"_r":"402"}	\N	\N
e63682ac-033a-4cdf-8781-984d506db123	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	3	5	{"_si":6,"_r":"411"}	\N	\N
d1b59e5b-aefe-4435-a39e-1a8edb94441a	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	3	6	{"_si":7,"_r":"411"}	\N	\N
fee0b037-0f91-4b04-acf8-48335134bdbe	6767bf50-d062-490e-ad9c-d2c509897f06	1e395270-3966-4eb2-87c7-7d4fd68343c4	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	4	1	{"_si":2,"_r":"309"}	\N	\N
334ea830-680b-4017-8a0f-28c566fd52e4	6767bf50-d062-490e-ad9c-d2c509897f06	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	4	2	{"_si":3,"_r":"202"}	\N	\N
5c3f74b1-daba-443d-a08c-17c95b95d21b	6767bf50-d062-490e-ad9c-d2c509897f06	26134ac2-6442-438f-9ca5-35033641d7ff	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	4	3	{"_si":4,"_r":"303"}	\N	\N
232f3e80-5bf5-44a8-8c8e-36709514ffa9	6767bf50-d062-490e-ad9c-d2c509897f06	8ecf7006-4bac-4c83-8b4a-02aa54854e37	9fc4d0b7-b409-4e58-9679-d16a809ff257	4	4	{"_si":5,"_r":"209"}	\N	\N
c0eafe13-e217-4523-8230-e0433025881b	0679d8f3-cf0b-41b3-a155-23003d46d4e0	7e8cbcce-a249-4712-9998-686db7dde626	03b355ed-0463-400a-89bc-981d9f0d4f9b	3	2	{"_si":1,"_w":"even","_r":"Ð¡ÐŸ1"}	\N	\N
48653aaa-cbf3-45c2-b540-71df00d26517	0679d8f3-cf0b-41b3-a155-23003d46d4e0	9f27386f-c472-4985-bf2b-9bb5d57e0800	03b355ed-0463-400a-89bc-981d9f0d4f9b	3	1	{"_si":0,"_w":"even","_r":"Ð¤ÐšÐ¡ (Ð•Ñ‚Ð°Ð¶ 1)"}	\N	\N
3019feef-bdb7-41cf-a5a9-9babef7a331b	6767bf50-d062-490e-ad9c-d2c509897f06	ff846b42-333f-463c-85db-098ca7d37491	abcb78a2-bf68-4647-833f-8a24b5ca71ca	4	5	{"type":"group","g1room":"207","g2sid":"ff846b42-333f-463c-85db-098ca7d37491","g2tid":"75809934-e2ba-4825-a02a-1e0b3d4e2d94","g2room":"307","_si":6}	\N	\N
a52199b9-1425-4773-91bf-5140b7faccaf	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	4	6	{"_si":7,"_r":"204"}	\N	\N
b7d4579e-1be9-45e9-9691-8528fd2086ee	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	4	7	{"_si":8,"_r":"204"}	\N	\N
927e0d79-5d10-413f-a4c5-e59a10b31c8f	6767bf50-d062-490e-ad9c-d2c509897f06	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	2ee31754-55bb-4cdf-8347-e311858e816c	5	1	{"_si":2,"_r":"304"}	\N	\N
77dff5da-45b2-4686-971a-8b7ed4f03669	6767bf50-d062-490e-ad9c-d2c509897f06	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	5	2	{"_si":3,"_r":"202"}	\N	\N
28325da9-fd48-47e7-8e1c-f99ca1dd8d15	6767bf50-d062-490e-ad9c-d2c509897f06	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	5	3	{"_si":4,"_r":"202"}	\N	\N
7f84da63-f1ba-42c1-b986-4c41c1bdfbba	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	5	4	{"_si":5,"_r":"205"}	\N	\N
c7c32280-1c67-4f4b-9ea1-b84c10fa428a	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	5	5	{"_si":6,"_r":"205"}	\N	\N
d9b2444b-c755-4337-a903-78c567c8d42f	6767bf50-d062-490e-ad9c-d2c509897f06	0263d371-e919-4229-8083-1f6cea95e5e5	5bd9c61b-298b-4eda-a941-ea9236c44868	5	6	{"_si":7,"_r":"205"}	\N	\N
e3f541b7-e3a4-46e5-8934-7ddb98d639a0	c0052f35-19b5-43f1-b748-ce552607185a	26134ac2-6442-438f-9ca5-35033641d7ff	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	1	2	{"_si":3,"_r":"303"}	\N	\N
1bd13009-0f56-435c-a509-d354ac89761c	c0052f35-19b5-43f1-b748-ce552607185a	1e395270-3966-4eb2-87c7-7d4fd68343c4	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	1	4	{"_si":5,"_r":"309"}	\N	\N
8c8bb477-a705-48ad-bfc1-14ddfb009f19	c0052f35-19b5-43f1-b748-ce552607185a	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	2ee31754-55bb-4cdf-8347-e311858e816c	1	5	{"_si":6,"_r":"301"}	\N	\N
d66d8e84-3a47-40e3-91bd-8143c6338915	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	1	6	{"_si":7,"_r":"411"}	\N	\N
ffed5307-1e23-4813-915e-3ff8f3f06625	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	1	7	{"_si":8,"_r":"411"}	\N	\N
2badbc72-ede4-444c-9533-9a5f26dfa9ab	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	2	1	{"_si":2,"_r":"202"}	\N	\N
22ea9285-9ccf-49f0-ac04-80267476a97a	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	2	2	{"_si":3,"_r":"202"}	\N	\N
b0b6755f-c852-49fc-8622-d95eceaa9202	c0052f35-19b5-43f1-b748-ce552607185a	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	1	3	{"_si":4,"_r":"304"}	\N	\N
72a8ba64-55ec-4cca-8e37-9dfd4208b7df	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	2	3	{"_si":4,"_r":"202"}	\N	\N
ebe31158-1526-41f8-9e5a-1dbd587b9a8b	c0052f35-19b5-43f1-b748-ce552607185a	8ecf7006-4bac-4c83-8b4a-02aa54854e37	2ee31754-55bb-4cdf-8347-e311858e816c	2	4	{"_si":5,"_r":"201"}	\N	\N
756cbb41-18e0-4c38-9854-fb72b6332342	c0052f35-19b5-43f1-b748-ce552607185a	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	2	5	{"_si":6,"_r":"404"}	\N	\N
44f6ce59-48f3-48ca-9f7b-0a6fa95faeb2	c0052f35-19b5-43f1-b748-ce552607185a	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	2	6	{"_si":7,"_r":"202"}	\N	\N
b04bc1e3-f80c-4ad8-a806-342e959be6ab	c0052f35-19b5-43f1-b748-ce552607185a	c1db3583-fd26-46b7-83de-c7bad9e25c62	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	2	7	{"_si":8,"_r":"202"}	\N	\N
3ade473d-fa42-4507-b01a-3690afebb807	c0052f35-19b5-43f1-b748-ce552607185a	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	3	1	{"_si":2,"_r":"202"}	\N	\N
cd0692a2-05a5-431e-87d3-2d7436d62f54	c0052f35-19b5-43f1-b748-ce552607185a	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	3	2	{"_si":3,"_r":"202"}	\N	\N
bc90104b-af95-49af-8ad6-da31123be1f3	9449fa9a-b188-41e4-a1bd-f03f8695596b	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	1	3	{"_si":3,"_r":"202"}	\N	\N
4799cc4b-633a-46b5-8284-1e756269f05c	c0052f35-19b5-43f1-b748-ce552607185a	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	1	1	{"_si":2,"_r":"202"}	\N	\N
04a12094-f3fa-44bb-8dea-68aff128177d	c0052f35-19b5-43f1-b748-ce552607185a	918592ab-f81e-4eaf-8e90-087e1c599f97	d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	3	3	{"_si":4,"_r":"406"}	\N	\N
6b9c2c40-4ac5-441a-bd39-5b416e864431	c0052f35-19b5-43f1-b748-ce552607185a	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	2ee31754-55bb-4cdf-8347-e311858e816c	3	4	{"_si":5,"_r":"304"}	\N	\N
812c1ace-1ff6-4fab-8ac1-5f89aa5febc6	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	3	5	{"_si":6,"_r":"204"}	\N	\N
56e2b4be-441b-42e3-bf8c-fb877ef881c8	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	3	6	{"_si":7,"_r":"204"}	\N	\N
8a817cd0-4952-43c2-b372-7420b6efcbf3	c0052f35-19b5-43f1-b748-ce552607185a	d3baa782-8463-4fe3-94e1-cd1f4bceb782	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	4	1	{"_si":2,"_r":"Ð¤Ð¡1"}	\N	\N
419c6bb4-555c-40a7-8b3b-23651d7d716e	c0052f35-19b5-43f1-b748-ce552607185a	9b1c642d-4d43-4a21-abb7-e669c69d09c1	9276b966-5be0-4721-8d12-fc25a9dab1db	4	2	{"_si":3,"_r":"409"}	\N	\N
0e7fd648-4508-4480-9a5f-d85dbdb0c47a	c0052f35-19b5-43f1-b748-ce552607185a	ff846b42-333f-463c-85db-098ca7d37491	abcb78a2-bf68-4647-833f-8a24b5ca71ca	4	3	{"type":"group","g1room":"207","g2sid":"ff846b42-333f-463c-85db-098ca7d37491","g2tid":"75809934-e2ba-4825-a02a-1e0b3d4e2d94","g2room":"307","_si":4}	\N	\N
ecd04716-939d-4b7c-b124-a32691e5157c	c0052f35-19b5-43f1-b748-ce552607185a	5c384e6a-2b3c-48e4-9361-6aebaddb1827	393dc9f9-9952-465d-aca0-30a1669357a2	4	4	{"_si":5,"_r":"301"}	\N	\N
17960562-add4-4120-aa19-b4c554b6841c	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	4	5	{"_si":6,"_r":"403"}	\N	\N
d1b3f1ab-6536-46ee-846f-c0fa8847c414	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	4	6	{"_si":7,"_r":"403"}	\N	\N
d8a6df39-f228-47e2-b612-63cde38d1650	c0052f35-19b5-43f1-b748-ce552607185a	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	4	7	{"_si":8,"_r":"404"}	\N	\N
c0b992d4-45c3-4df1-83d1-6eb67ac68411	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	5	1	{"_si":2,"_r":"205"}	\N	\N
11636151-1431-44c3-b153-0ea107af0b9d	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	5	2	{"_si":3,"_r":"205"}	\N	\N
8a6b1762-37e4-467d-bcce-663672c40cd2	c0052f35-19b5-43f1-b748-ce552607185a	0263d371-e919-4229-8083-1f6cea95e5e5	8afd904f-bde4-487d-8b44-2b100bd8b5ca	5	3	{"_si":4,"_r":"205"}	\N	\N
2fec1383-7a42-4256-b581-64a350439fcb	c0052f35-19b5-43f1-b748-ce552607185a	1e395270-3966-4eb2-87c7-7d4fd68343c4	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	5	4	{"_si":5,"_r":"309"}	\N	\N
f5354f57-c598-4363-9252-f4218bbe51de	c0052f35-19b5-43f1-b748-ce552607185a	a950de6f-4c1c-42c6-ac82-03b517212659	f25fb2d6-b95a-4747-bfa5-44204da1d38c	5	5	{"_si":6,"_r":"402"}	\N	\N
2ee851c6-82dc-4053-95f1-7b922b3c3b61	c0052f35-19b5-43f1-b748-ce552607185a	d3baa782-8463-4fe3-94e1-cd1f4bceb782	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	5	6	{"_si":7,"_r":"Ð¤Ð¡1"}	\N	\N
dd30c896-4fa9-459d-bc12-b257eeae5f78	c0052f35-19b5-43f1-b748-ce552607185a	7e8cbcce-a249-4712-9998-686db7dde626	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	5	7	{"_si":8,"_r":"Ð¤Ð¡1"}	\N	\N
f6ffc8d1-d226-405e-a0ee-4b6a3b98447c	9449fa9a-b188-41e4-a1bd-f03f8695596b	7e8cbcce-a249-4712-9998-686db7dde626	03b355ed-0463-400a-89bc-981d9f0d4f9b	1	1	{"_si":1,"_r":"Ð¡ÐŸ3"}	\N	\N
c9ca6fcf-4065-4572-8864-21a2e028117d	9449fa9a-b188-41e4-a1bd-f03f8695596b	d3baa782-8463-4fe3-94e1-cd1f4bceb782	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	1	2	{"_si":2,"_r":"Ð¤Ð¡1"}	\N	\N
cac917cf-f623-4340-9b85-717436f70620	9449fa9a-b188-41e4-a1bd-f03f8695596b	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	2ee31754-55bb-4cdf-8347-e311858e816c	1	4	{"_si":4,"_r":"303"}	\N	\N
a1a14696-181c-4e5e-9814-af7564df0da4	9449fa9a-b188-41e4-a1bd-f03f8695596b	918592ab-f81e-4eaf-8e90-087e1c599f97	d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	1	5	{"_si":5,"_r":"405"}	\N	\N
ec01330c-0b55-49fb-b948-8d0c71338df9	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	1	6	{"_si":6,"_r":"205"}	\N	\N
0f9acff3-5dec-491b-8a29-f01424dcb54b	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	1	8	{"_si":8,"_r":"205"}	\N	\N
d03c22d4-d441-4ed5-92a0-506890c49442	9449fa9a-b188-41e4-a1bd-f03f8695596b	9b1c642d-4d43-4a21-abb7-e669c69d09c1	9276b966-5be0-4721-8d12-fc25a9dab1db	2	1	{"_si":2,"_r":"409"}	\N	\N
5d0a9c28-2c7b-46e7-9b83-d9dfc000d800	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	2	2	{"_si":3,"_r":"204"}	\N	\N
7c4564a7-8de9-4f47-b0fd-447703d3f862	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	2	3	{"_si":4,"_r":"204"}	\N	\N
bff2325d-326f-4a9a-8c8d-dfa0b5ebb9a2	9449fa9a-b188-41e4-a1bd-f03f8695596b	ff846b42-333f-463c-85db-098ca7d37491	abcb78a2-bf68-4647-833f-8a24b5ca71ca	2	4	{"type":"group","g1room":"207","g2sid":"ff846b42-333f-463c-85db-098ca7d37491","g2tid":"75809934-e2ba-4825-a02a-1e0b3d4e2d94","g2room":"208","_si":5}	\N	\N
595f51e8-071e-446a-94a7-703e02f2401c	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	2	5	{"_si":6,"_r":"206"}	\N	\N
f4db7d13-4820-4dcc-82e8-20d94eb859e0	9449fa9a-b188-41e4-a1bd-f03f8695596b	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	2	6	{"_si":7,"_r":"404"}	\N	\N
83aa7a6d-5352-4427-b929-ce185789a289	9449fa9a-b188-41e4-a1bd-f03f8695596b	c1db3583-fd26-46b7-83de-c7bad9e25c62	d3301649-e6bf-4ecf-978c-75470ea696ce	2	7	{"_si":8,"_r":"404"}	\N	\N
039317e5-3d97-44d1-8125-264aedfd9367	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	3	1	{"_si":2,"_r":"304"}	\N	\N
01fa1be3-182f-4fb8-94c6-f3686d1e26c2	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	3	2	{"_si":3,"_r":"304"}	\N	\N
5415c8f7-60af-49bf-82ef-e433bb0192af	9449fa9a-b188-41e4-a1bd-f03f8695596b	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	3	4	{"_si":5,"_r":"404"}	\N	\N
85195cdb-09f5-495b-8ac8-58a2a3589b7b	9449fa9a-b188-41e4-a1bd-f03f8695596b	d3baa782-8463-4fe3-94e1-cd1f4bceb782	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	3	3	{"_si":4,"_r":"Ð¤Ð¡1"}	\N	\N
9fec5ea9-75eb-4940-9d9e-d95028ec13de	9449fa9a-b188-41e4-a1bd-f03f8695596b	8ecf7006-4bac-4c83-8b4a-02aa54854e37	9fc4d0b7-b409-4e58-9679-d16a809ff257	3	5	{"_si":6,"_r":"209"}	\N	\N
1a30cd16-c058-4b3a-bb3b-16e6e776e314	9449fa9a-b188-41e4-a1bd-f03f8695596b	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	2ee31754-55bb-4cdf-8347-e311858e816c	3	6	{"_si":7,"_r":"302"}	\N	\N
13520cb3-59b6-4f72-b1dd-ad6fec7cffff	9449fa9a-b188-41e4-a1bd-f03f8695596b	5c384e6a-2b3c-48e4-9361-6aebaddb1827	393dc9f9-9952-465d-aca0-30a1669357a2	4	1	{"_si":2,"_r":"303"}	\N	\N
6ff27ec5-c424-4031-94ba-99aab02528b6	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	4	2	{"_si":3,"_r":"205"}	\N	\N
31fb92a5-63df-4d37-b86e-8c7e6b866e58	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	4	3	{"_si":4,"_r":"205"}	\N	\N
fb5ee000-7245-4c58-9a6b-7d657d7fd826	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	4	4	{"_si":5,"_r":"205"}	\N	\N
071291fc-80a2-4af5-a1ba-9b0c35e459e2	9449fa9a-b188-41e4-a1bd-f03f8695596b	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	4	5	{"_si":6,"_r":"202"}	\N	\N
cf125b13-21e2-4d18-942a-dc9c18d88679	9449fa9a-b188-41e4-a1bd-f03f8695596b	1e395270-3966-4eb2-87c7-7d4fd68343c4	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	4	6	{"_si":7,"_r":"309"}	\N	\N
215746c5-744a-427c-bbf1-6a4274260806	9449fa9a-b188-41e4-a1bd-f03f8695596b	a950de6f-4c1c-42c6-ac82-03b517212659	f25fb2d6-b95a-4747-bfa5-44204da1d38c	5	1	{"_si":2,"_r":"402"}	\N	\N
5978b9f4-36ab-4337-9316-381c6fa11083	9449fa9a-b188-41e4-a1bd-f03f8695596b	26134ac2-6442-438f-9ca5-35033641d7ff	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	5	2	{"_si":3,"_r":"303"}	\N	\N
44995ddc-1209-4de8-b74d-70d64d3a0ec9	9449fa9a-b188-41e4-a1bd-f03f8695596b	1e395270-3966-4eb2-87c7-7d4fd68343c4	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	5	3	{"_si":4,"_r":"309"}	\N	\N
ff248ac1-fc86-4c1f-a189-7947bca24c33	9449fa9a-b188-41e4-a1bd-f03f8695596b	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	5	4	{"_si":5,"_r":"202"}	\N	\N
8766d01d-f9ed-469e-a207-4c269874dba5	9449fa9a-b188-41e4-a1bd-f03f8695596b	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	5	5	{"_si":6,"_r":"202"}	\N	\N
fb21f1cd-6a67-4d6e-9b9b-06c2f0d29b21	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	1	7	{"_si":7,"_r":"205"}	\N	\N
4cad8d11-11de-4993-a7d9-45a24acac2d9	9449fa9a-b188-41e4-a1bd-f03f8695596b	8900d5a9-54b2-40a2-9f3f-cce625a528ee	d3301649-e6bf-4ecf-978c-75470ea696ce	5	6	{"_si":7,"_r":"404"}	\N	\N
8fc37389-1162-47e9-94e5-051448d90272	9449fa9a-b188-41e4-a1bd-f03f8695596b	0263d371-e919-4229-8083-1f6cea95e5e5	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	5	7	{"_si":8,"_r":"202"}	\N	\N
64ce3e5d-f8fe-4868-9e28-8b4763b02106	0679d8f3-cf0b-41b3-a155-23003d46d4e0	025b7098-ec6a-44b4-82ad-4f61beaaa60b	468aa2df-fbab-4528-8b78-022aa90a367d	4	1	{"_si":1,"_r":"405"}	\N	\N
d6ffe52e-ab66-4a8e-8cb2-1cb7118b070d	0da6515c-76a5-4e88-9be6-95285765b6b5	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	98b78c0b-7c84-40e9-89a9-e3d5be663124	5	7	{"_si":0,"_r":"222"}	\N	\N
\.
--
-- Data for Name: students; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.students (id, user_id, class_id, parent_id, student_number, created_at) FROM stdin;
a760053a-a513-43e2-acc4-ad43c4e191b0	9de540c3-e075-4298-8b11-ab905fe95afd	0da6515c-76a5-4e88-9be6-95285765b6b5	\N	02	2026-04-30 17:58:43.094268+00
c9427bb3-2e55-4421-b0e9-7309505850dd	d57dda76-5457-4047-994f-b1400ae7134e	0da6515c-76a5-4e88-9be6-95285765b6b5	\N	03	2026-04-30 17:58:43.094268+00
1727fd7a-a0c9-44ed-a87a-0eedb01bc388	ff2f431f-9c9c-472c-b0dc-3c702fda5701	0da6515c-76a5-4e88-9be6-95285765b6b5	\N	04	2026-04-30 17:58:43.094268+00
fa165758-29ec-441f-852e-eac5c761cfff	2f4974ff-e337-4876-b3fc-ae22dacb51f3	\N	\N	\N	2026-05-08 18:26:03.809532+00
50703b82-948b-46c4-bd36-605eff92bae9	caf137d3-2747-4871-af7b-c3e12fc1ed73	\N	\N	\N	2026-05-09 11:27:33.642372+00
3c8c1b01-bfd1-4e7f-aaaf-f89ef5c93317	871d6753-75a2-4337-8634-59b358515198	\N	\N	\N	2026-05-09 11:28:17.722899+00
21ac04bf-7f5a-495d-a6cd-6a45a3be724c	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	\N	\N	\N	2026-05-09 11:29:12.17233+00
1f6ad84c-e875-4c41-8f93-428ef505f5f6	468aa2df-fbab-4528-8b78-022aa90a367d	\N	\N	\N	2026-05-09 11:29:56.676482+00
0083bf0b-9710-4e07-8a12-d7639e7edaab	9d3617cc-b602-422f-9846-a051964d708f	\N	\N	\N	2026-05-09 11:30:34.258699+00
d4bd2d69-4a38-443c-a3be-460d08f321fd	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	\N	\N	\N	2026-05-09 11:31:09.501113+00
6f72de2c-3966-497d-8053-dcaa563220cd	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	\N	\N	\N	2026-05-09 11:31:47.555161+00
9cc4674e-d0d8-49b0-b183-9b53c590b48d	7d11af96-8b2a-4fd7-a334-17631d54d810	\N	\N	\N	2026-05-09 11:32:30.218861+00
d8484f6a-3eb1-4de2-8911-5af8f49c5376	228ae309-5819-4832-8f88-ada492696d5b	\N	\N	\N	2026-05-09 11:33:07.875124+00
0ea153ca-0762-46cf-a30e-8fd9e79af068	80957de6-bf2b-49c1-9665-4275d4274b5f	\N	\N	\N	2026-05-09 11:33:41.216152+00
7f44012e-cced-4ed3-8f13-927cf3dc4b3c	cec4f110-4127-4f08-9352-43aba5d23ba2	\N	\N	\N	2026-05-09 11:34:32.021765+00
64c02dd3-eff3-4fd8-a85b-9b54db2d0d4e	5a5eaa7e-0491-43f6-894e-5185af3d0278	\N	\N	\N	2026-05-10 17:02:35.622807+00
b451794f-b800-4280-a129-6e87cba78d1a	c03c6bc7-94ed-4b78-95ca-a1c226cd8172	\N	\N	\N	2026-05-10 17:03:34.969732+00
add984f1-ddeb-4b3e-878d-1fe15bd379a0	638fe9ee-3398-40ef-9abd-cdbaae86f80d	\N	\N	\N	2026-05-10 17:04:08.231848+00
99ff1c8b-5192-4b0d-b9e2-3f067fb88538	03b355ed-0463-400a-89bc-981d9f0d4f9b	\N	\N	\N	2026-05-10 17:05:09.696586+00
ca4f0210-8a0b-4cf5-9332-633627243d20	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	\N	\N	\N	2026-05-10 17:05:42.837529+00
6792cb1c-3aec-49ad-8cc6-e9c698abe3b5	393dc9f9-9952-465d-aca0-30a1669357a2	\N	\N	\N	2026-05-10 17:06:32.741631+00
a40cb4da-ca5d-4f98-8ec6-fd974e109b83	d3301649-e6bf-4ecf-978c-75470ea696ce	\N	\N	\N	2026-05-10 17:07:04.587667+00
e95436ac-484a-4ab7-8d1c-abb8a8fae847	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	\N	\N	\N	2026-05-10 17:07:45.320477+00
9415dfca-050f-4906-b22c-2da66d3a156f	ef44461c-c577-4995-a551-342c7826d699	\N	\N	\N	2026-05-10 17:08:18.876484+00
a27e74ad-a899-4391-80bc-6acb2f8ea55b	247f9712-be2f-4180-bff7-cfecb26235ef	\N	\N	\N	2026-05-10 17:09:44.999825+00
a4af44c4-75cc-4516-b012-eb128e642649	6978c227-d3b0-4417-85bc-87cbaf854886	\N	\N	\N	2026-05-10 17:10:19.160982+00
8d37ca41-f4f7-4219-a50c-696029d500f0	d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	\N	\N	\N	2026-05-10 17:10:48.928081+00
63f43888-3fd2-4e44-826a-c44303e9b649	5c7130e8-d94c-45be-8f40-bd9aa10df333	\N	\N	\N	2026-05-10 17:11:31.627199+00
5fe8bcff-66ea-4171-a59a-ca2fe00f3bd1	5bd9c61b-298b-4eda-a941-ea9236c44868	\N	\N	\N	2026-05-10 17:12:08.956977+00
d6614b7c-a64d-4fd8-aa73-538b9f8b4f29	6c1f838b-7293-4899-b506-780737021f0a	\N	\N	\N	2026-05-10 17:13:05.132203+00
9ddd7a64-3884-4e1d-84be-d3dd642e303e	abcb78a2-bf68-4647-833f-8a24b5ca71ca	\N	\N	\N	2026-05-10 17:13:42.644598+00
d01f370c-9a32-4388-a1e7-7a0320d7e769	9b0b6a86-e3df-4ff5-ba37-c0d6f706dae2	\N	\N	\N	2026-05-10 17:14:15.881394+00
40dd3d26-b5da-4bfb-bb9f-eb90060859e6	0ce08bc6-5c21-429c-b9a5-2a901a6c0ee8	\N	\N	\N	2026-05-10 17:14:50.346377+00
b73fc9d6-5b9f-41df-9931-dcce745cd175	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	\N	\N	\N	2026-05-10 17:15:20.367725+00
5e69f18e-7bd4-4fa9-9b5f-41ac9433b234	4288a7c8-6dd3-45b0-85f8-62eeb18ffbc4	\N	\N	\N	2026-05-10 17:15:54.726026+00
2b3fb393-13a5-40e5-8070-02358c0c4dcf	ad3e5330-529f-4119-910e-97b80a058560	\N	\N	\N	2026-05-10 17:16:39.075203+00
9a1fb2ff-9551-47e2-8d54-5db825afcffc	1b449e92-0c33-4a2b-8571-f71b355c5a6f	\N	\N	\N	2026-05-10 17:17:12.493391+00
61498c00-229c-42cb-afe6-3910d6581f8e	c499b997-82ee-4b8a-84c1-75bccdfd6222	\N	\N	\N	2026-05-10 17:17:45.452586+00
e0782812-5fe7-4958-8f09-2756043bd92e	a165853c-8ffb-4152-931e-4bb58650bbf6	\N	\N	\N	2026-05-10 17:18:16.262433+00
c190fbc4-ec4d-4453-bf86-840798b817d8	8afd904f-bde4-487d-8b44-2b100bd8b5ca	\N	\N	\N	2026-05-10 17:18:50.462567+00
62ee9673-ebd8-4b25-aafc-ed43b7adeea4	fa261d69-bb62-4e9b-85e6-a6124a2e3802	\N	\N	\N	2026-05-10 17:19:38.485034+00
6548fe71-b52c-46d9-a83a-33ac1b3a4865	9276b966-5be0-4721-8d12-fc25a9dab1db	\N	\N	\N	2026-05-10 17:20:35.198815+00
11e42836-0494-4d2a-8e91-4749c6c61b54	d8a6af85-ae1d-4c77-8150-b6248bc8bdb8	\N	\N	\N	2026-05-10 17:21:04.120862+00
881c1ab4-0d40-46e0-867a-5f59648a67d3	619e5ade-a9bc-4a3b-be71-911c6116ad38	\N	\N	\N	2026-05-10 17:21:38.217056+00
a221b771-f88e-4626-8e93-13ad5c850843	189cd9fc-f716-4fb9-84eb-60f8dedc9927	\N	\N	\N	2026-05-10 17:22:10.272341+00
409c2324-b66c-43db-a9b5-f3a6528ab83a	67353d39-3b94-49e4-8e42-3a0aeb555685	\N	\N	\N	2026-05-10 17:22:48.749793+00
7d60dd4b-5d1a-464e-aa77-6c27c4b59f84	92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	\N	\N	\N	2026-05-10 17:23:15.889038+00
9b2c538e-4dc8-438a-9689-57cc77b26f70	793c9ca6-2422-43b3-ae42-0d650f032ea7	\N	\N	\N	2026-05-10 17:23:55.043261+00
b6cfdd0e-ef8e-4da3-b282-5540f96cd468	9d52f768-53ee-4eef-855f-6ce3564f2f12	\N	\N	\N	2026-05-10 17:24:23.753675+00
0e84b9ef-d5b9-422e-b144-ef08c7158b88	bed48b25-7f81-4eb8-b3d4-d75ba9aceed9	\N	\N	\N	2026-05-10 17:24:53.097635+00
63c5c343-e839-4e19-a5f1-23032405e3b0	5ef97d4b-96f9-496b-af6b-db6106c6c23f	\N	\N	\N	2026-05-10 17:25:27.179905+00
7e902c8e-1cc9-4b9f-a4f5-376ff000f896	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	\N	\N	\N	2026-05-10 17:26:08.040906+00
d937d36a-a7d7-423a-bc74-01b1c376e29c	2ee31754-55bb-4cdf-8347-e311858e816c	\N	\N	\N	2026-05-10 17:26:32.398071+00
eb909c24-d1ef-4e1d-84d1-d961bc3c229c	78cceb6f-e4ca-4848-b842-bde64d286416	\N	\N	\N	2026-05-10 17:27:03.249531+00
de55ac6c-ccab-479a-8c26-4f8b66a5e271	9fc4d0b7-b409-4e58-9679-d16a809ff257	\N	\N	\N	2026-05-10 17:27:35.698562+00
fd1a9d9e-cdf3-4b42-a666-aa18f0d4bd2b	f25fb2d6-b95a-4747-bfa5-44204da1d38c	\N	\N	\N	2026-05-10 17:28:07.080603+00
1aafbd9f-03c0-4001-aea8-3116332fc05d	75027e60-07b9-4999-a54e-a83fa794d97b	\N	\N	\N	2026-05-10 17:28:34.696281+00
72a0111c-4f0d-42be-9172-7a77c222f67d	f677a0bb-f33b-42f6-b031-424298ede98d	\N	\N	\N	2026-05-10 17:29:04.594357+00
8c4da0bf-8de1-4286-8564-c6f3be257c5c	75809934-e2ba-4825-a02a-1e0b3d4e2d94	\N	\N	\N	2026-05-10 17:29:39.875311+00
2c42a349-62a0-4390-b5dd-947525808e3e	ba5eab41-8718-41c6-aa3b-1b480663bb12	\N	\N	\N	2026-05-10 17:33:14.52969+00
add68e2e-cbd9-4c0c-a8ea-f77a340fd329	5b9482ab-6fa4-40b6-960a-a1b58e43ba45	\N	\N	\N	2026-05-10 17:33:43.492379+00
05f406a7-3d99-4ae4-a7b2-2d540785b7d2	5a55b8dd-ef3c-409d-bfce-78993bf72f5b	\N	\N	\N	2026-05-10 17:37:41.350912+00
\.
--
-- Data for Name: subjects; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.subjects (id, name, code, color, created_at) FROM stdin;
645a114b-23c4-45c0-a0e5-0837dd9a6c00	��`;30lA:8 578: 8 ;8�5l0�Rl0	BEL	#3b82f6	2026-04-27 21:02:20.812601+00
8900d5a9-54b2-40a2-9f3f-cce625a528ee	�S0�5<0�8:0	MAT	#ef4444	2026-04-27 21:02:20.812601+00
025b7098-ec6a-44b4-82ad-4f61beaaa60b	5<A:8 578:	Н�"	#be9604	2026-05-03 17:39:10.593748+00
c1db3583-fd26-46b7-83de-c7bad9e25c62	'0A =0 :;0A0	ЧН�a	#d1b500	2026-05-03 17:41:59.884234+00
fa2ef026-ac3c-455c-943f-566e962ed647	�l0640=A:> >1l07>20=85	��~	#9506bc	2026-05-03 17:45:35.115266+00
d3baa782-8463-4fe3-94e1-cd1f4bceb782	$878�!5A:> 2�`7?8�0=85 8 A?>l�	Фвис	#00ff11	2026-05-09 17:20:24.511666+00
7e8cbcce-a249-4712-9998-686db7dde626	�S>4R; A?>l�=8 459=>A�8	�SС�	#2bff00	2026-05-09 17:20:42.312803+00
750c27ea-0fd0-4e8b-b201-a5be7c02ed3f	$R�1>;	�SС�	#00ff11	2026-05-09 17:21:21.479639+00
b3523f8f-b9a6-46eb-a2bd-f413e45e0ff6	�S0�5<0�8�!5A:8 >A=>28 =0 <0��8==>�> >1R�!5=85 8 87:RA�25= 8=�5;5:� (��#' - !�x�x)	�S�~Н�S�~������	#a600ff	2026-05-03 17:38:46.116733+00
4e6e935d-b65b-46f1-9249-41daed1b9098	��`;30lA:8 578: 8 ;8�5l0�Rl0 ($#' - ��x/�l#�x)	Ф�	#ff0000	2026-05-03 17:39:34.072769+00
845e7141-0ab4-4a45-8335-3221b23662d1	�~15:�=>->l85=�8l0=> ?l>3l0<8l0=5 (��#' - �~��x�x)	�~�~�x	#ff00c8	2026-05-03 17:40:35.663289+00
f299f552-6732-49fa-81bf-d933096b0940	'R64 578: ?> ?l>�5A8O�0 (�~1�x�x)	Ч�"�x�x	#195002	2026-05-03 17:41:28.78007+00
65a72256-b6bb-4ff3-9429-56ed4a624ce6	�078 40==8 (��#' - �~��x�x)	��	#00bfff	2026-05-03 17:41:04.962899+00
a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	�078 40==8 - #�x (��#' - �~��x�x)	��-У�x	#00eeff	2026-05-03 17:42:21.772711+00
215e1769-5630-4666-b995-73ef007f0470	�S0�5<0�8�!5A:8 >A=>28 =0 <0��8==>�> >1R�!5=85 8 87:RA�25= 8=�5;5:� - #�x (��#' - !�x�x)	�S�~Н�S�~������ - У�x	#4000d6	2026-05-09 18:43:17.18302+00
e1f7bd4b-2d5e-4cb6-9ecc-4895eb522712	�S0��8==> >1R�!5=85 - #�x (��#' - !�x�x)	�S�~ - У�x	#619eff	2026-05-03 17:43:18.795776+00
a7af1890-2f9d-43ca-8bc8-bed8d792f07d	�S0��8==> >1R�!5=85 (��#' - !�x�x)	�S�~	#5092fb	2026-05-03 17:43:36.454466+00
8fcb18b8-7e3b-4677-9374-127079f920ca	�xl>3l0<8l0=5 8 l>1>�8:0-#�x (��#' -  �x�x)	�x��Р - У�x	#5391f3	2026-05-03 17:44:02.449644+00
786b49a1-f261-4559-b24a-b49f738448c9	�~?5l0� 8>==8 A8A�5<8 (��#' - !�x�x)	�~С	#c27b00	2026-05-03 17:44:44.720154+00
2ee1d523-196c-4aae-ba27-399aee8ea20a	�~?5l0� 8>==8 A8A�5<8 - #�x (��#' - !�x�x)	�~С - У�x	#a88400	2026-05-09 11:40:24.494622+00
d66dc7a6-7d07-4345-9f9d-8f6fd171a215	 07l01>�:0 =0 A>��R5l (��#' - �~��x�x)	РНС	#ff0000	2026-05-03 17:45:03.436879+00
5a3ded33-9f56-4782-807a-c28946324150	�~15:�=>->l85=�8l0=> ?l>3l0<8l0=5 - #�x (��#' - �~��x�x)	�~�~�x - У�x	#3884ff	2026-05-03 17:42:53.907844+00
35f4008f-2184-4da4-bcbe-4e3708b9cdff	 07l01>�:0 =0 A>��R5l - #�x (��#' - �~��x�x)	РНС - У�x	#c4cf30	2026-05-03 17:44:25.660337+00
00000000-0000-0000-0000-000000000003	{"type":"horarium","entries":[]}	__horarium__	#888	2026-05-09 20:08:50.85945+00
1e395270-3966-4eb2-87c7-7d4fd68343c4	$878:0 8 0A�l>=><8O	Фиа	#dc48f9	2026-05-10 09:04:05.309385+00
26134ac2-6442-438f-9ca5-35033641d7ff	�5>3l0�8O 8 8:>=><8:0	�ии	#75e3ff	2026-05-10 09:04:31.528416+00
9b1c642d-4d43-4a21-abb7-e669c69d09c1	%8<8O 8 >?0720=5 =0 >:>;=0�0 Al540	Хоос	#548b3c	2026-05-10 09:05:08.006579+00
8ecf7006-4bac-4c83-8b4a-02aa54854e37	�8>;>38O 8 74l02=> >1l07>20=85	�изо	#11ff00	2026-05-10 09:05:31.287615+00
5c384e6a-2b3c-48e4-9361-6aebaddb1827	$8;>A>�8O	Ф	#b65902	2026-05-10 09:05:54.554953+00
b28b1695-88ab-4c7f-8bdd-fc306ba814e8	��:>=><8:0 (�~1�x�x)	��	#00854b	2026-05-10 09:06:18.012753+00
0263d371-e919-4229-8083-1f6cea95e5e5	=3;89A:8 578:	Ае	#008f45	2026-05-10 09:06:38.027596+00
9f27386f-c472-4985-bf2b-9bb5d57e0800	!?>l�=8 459=>A�8 (2>;591>;)	�SС�	#0aaeab	2026-05-10 09:07:48.83218+00
ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	��A�>l8O 8 � 828;870� 88	��и� 	#ffffff	2026-05-10 09:08:10.298705+00
6c3362f7-95fa-494e-b867-4e7ebec882ea	�838�0;=8 �5�&=>;>388 2 187=5A0 - #�x (��#' -  �x�x)	�Тв�У	#381599	2026-05-10 09:08:55.753981+00
918592ab-f81e-4eaf-8e90-087e1c599f97	�xl8;>6=0 8:>=><8:0 (��#' -  �x�x)	�xи	#3b96f7	2026-05-10 09:09:18.498823+00
b8fb61ef-eada-4879-af1a-e7880c4a60ee	;3>l8�<870� 8O 8 ?l>3l0<8l0=5 (��#' -  �x�x)	Аип	#4f86ba	2026-05-10 09:09:46.879136+00
47db4b12-f520-4a04-8bff-eaff63890851	�S0�5<0�8:0 ($#' - ��x/�l#�x)	Ф�S	#8081a8	2026-05-10 09:10:28.541887+00
326c3835-d097-4e39-a205-30b16b82a984	�~l30=870� 8>==8 �>l<8 =0 187=5A0 - #�x	�~�бУ	#23a300	2026-05-10 17:01:42.365109+00
00000000-0000-0000-0000-000000000001	{"type":"school_cfg","fullName":"�xl>�5A8>=0;=0 38<=078O ?> 8:>=><8:0 8 �5�&=>;>388 \\"�-l ��20= �>3>l>2\\"","shortName":"�x���" \\"�-l ��20= �>3>l>2\\"","kind":"�xl>�5A8>=0;=0 38<=078O","city":"�0l=0","address":"�0l=0, 6.:. �S;04>A�, R;. \\"�0A8; '5:0;0l>2\\"","phone":"+35952747830","website":"http://pgi-varna.com","email":"info-400044@edu.mon.bg","directorName":"�50= �0A8;52","directorId":null,"deputyDirectorIds":["a165853c-8ffb-4152-931e-4bb58650bbf6","5ef97d4b-96f9-496b-af6b-db6106c6c23f"],"iban":"BG51CECB97903124161200","bank":"&5=�l0;=0 :>>?5l0�82=0 10=:0 �","bic":"CECBBGSF"}	__school_cfg__	#888	2026-05-09 18:24:08.910808+00
ff846b42-333f-463c-85db-098ca7d37491	��=�>l<0� 8>==8 �5�&=>;>388 (�~�~�x)	���	#79808b	2026-05-10 18:06:02.919666+00
fac12587-96b2-4bee-b411-deb6a81a0349	�xl>872>4A�25=0 ?l0:�8:0 (��#' - !�x�x)	�xп	#afcf72	2026-05-10 18:06:21.588755+00
4b1b2dbb-54f8-46bc-9327-8a00da6a4969	�4l02>A;>2=8 8 157>?0A=8 RA;>28O =0 �lR4 (�~1�x�x)	�бђ�	#c99ed1	2026-05-10 18:06:58.455201+00
3f0d14cb-b965-4e35-a87d-e6d12030a5d0	�xl>3l0<8l0=5 (��#' - �~��x�x)	�xѬог	#0846aa	2026-05-10 18:07:13.24848+00
12596d8a-40b2-4334-9744-cb2b7ffcac7b	#2>4 2 >15:�=>->l85=�8l0=>�> ?l>3l0<8l0=5 (��#' - �~��x�x)	Уооп	#b28015	2026-05-10 18:09:09.163193+00
001511b8-284a-43bb-a94b-1f6a795c9bbe	#2>4 2 >15:�=>->l85=�8l0=>�> ?l>3l0<8l0=5 - #�x (��#' - �~��x�x)	Уооп - У�x	#c4930e	2026-05-10 18:09:33.797473+00
5fbc7965-2dd2-4ab8-bb1a-34f5de39fca6	#2>4 2 0;3>l8�<8�5 8 A�lR:�Rl8�5 >� 40==8 - #�x (��#' - �~��x�x)	Уасд - У�x	#5674a4	2026-05-10 09:11:17.840655+00
0e52bdb5-04f8-40de-80fd-80618c91424e	#2>4 2 0;3>l8�<8�5 8 A�lR:�Rl8�5 >� 40==8 (��#' - �~��x�x)	Уасд	#5383d0	2026-05-10 09:10:54.785151+00
01feddcd-d727-41d7-8efe-59c9e47e54c1	�xl>3l0<8l0=5 - #�x	�xѬог - У�x	#0b4198	2026-05-10 18:07:31.460468+00
a8d5bba5-4c1d-4383-963b-0d29e3a06065	#2>4 2 ?l>3l0<8l0=5�> (��#' - �~��x�x)	Увп	#2b5aa6	2026-05-10 18:10:34.353951+00
7be2aab7-8b04-48f6-8cc3-c392122b3db7	#2>4 2 ?l>3l0<8l0=5�> - #�x (��#' - �~��x�x)	Увп - У�x	#0c439d	2026-05-10 18:10:49.301232+00
ffcee840-d745-42e1-9609-a3d6ac49e04b	!?>l�=8 459=>A�8 (�5=8A =0 <0A0)	�SС�	#a1c181	2026-05-10 18:12:41.027798+00
a950de6f-4c1c-42c6-ac82-03b517212659	�xl54?l85<0�!5A�2> (�~1�x�x)	�xѬед	#465253	2026-05-10 18:50:10.274494+00
\.
--
-- Data for Name: teacher_subjects; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.teacher_subjects (id, teacher_id, subject_id, class_id) FROM stdin;
384c2022-c55a-4f48-8990-c9d99b764222	9d3617cc-b602-422f-9846-a051964d708f	8900d5a9-54b2-40a2-9f3f-cce625a528ee	0da6515c-76a5-4e88-9be6-95285765b6b5
4e56b38c-021b-4a90-b413-680cdd86c46d	29e98a3c-b796-43c7-ad4c-2ff2b0cf325f	645a114b-23c4-45c0-a0e5-0837dd9a6c00	5c77b60d-c17a-4920-8637-3351995f5656
be14e532-a816-4ebd-bc39-fde61e56c51f	7d11af96-8b2a-4fd7-a334-17631d54d810	786b49a1-f261-4559-b24a-b49f738448c9	0da6515c-76a5-4e88-9be6-95285765b6b5
3d50c7dd-7d68-4774-b659-f080fbcd2701	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	d3baa782-8463-4fe3-94e1-cd1f4bceb782	0da6515c-76a5-4e88-9be6-95285765b6b5
01403d2c-bd11-4c4f-a2a0-9b2b42c1fd42	a165853c-8ffb-4152-931e-4bb58650bbf6	8ecf7006-4bac-4c83-8b4a-02aa54854e37	0679d8f3-cf0b-41b3-a155-23003d46d4e0
25834f11-c54e-495a-b0c0-2eb85e333418	3556f553-eed0-4357-920a-a2636c58fd95	65a72256-b6bb-4ff3-9429-56ed4a624ce6	0da6515c-76a5-4e88-9be6-95285765b6b5
2a3dbe48-4511-40bc-8c95-2ade89ec068e	3556f553-eed0-4357-920a-a2636c58fd95	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	0da6515c-76a5-4e88-9be6-95285765b6b5
975806ce-5ce9-4b43-bed5-eaa6bdcdfedc	98b78c0b-7c84-40e9-89a9-e3d5be663124	65a72256-b6bb-4ff3-9429-56ed4a624ce6	0da6515c-76a5-4e88-9be6-95285765b6b5
1f348afa-c6af-40c4-8398-0a54aabe0d22	29e98a3c-b796-43c7-ad4c-2ff2b0cf325f	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	0da6515c-76a5-4e88-9be6-95285765b6b5
6dfeb412-fc66-4bf5-9713-70188f790281	eee3eabe-b6c0-4f0b-8467-59241b90ccb1	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	0da6515c-76a5-4e88-9be6-95285765b6b5
41f5f3eb-e84c-43d4-aa73-e0c7d1d990f3	9d3617cc-b602-422f-9846-a051964d708f	645a114b-23c4-45c0-a0e5-0837dd9a6c00	0da6515c-76a5-4e88-9be6-95285765b6b5
26a09e59-280f-4d70-ab33-f79be059b4b0	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	215e1769-5630-4666-b995-73ef007f0470	0da6515c-76a5-4e88-9be6-95285765b6b5
4711b99f-b586-4fee-aaf0-46de169d15a3	638fe9ee-3398-40ef-9abd-cdbaae86f80d	326c3835-d097-4e39-a205-30b16b82a984	0679d8f3-cf0b-41b3-a155-23003d46d4e0
d320be80-573d-4170-b1be-9a421578e793	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	b3523f8f-b9a6-46eb-a2bd-f413e45e0ff6	0da6515c-76a5-4e88-9be6-95285765b6b5
a388b09a-4c6b-4803-a0a5-48c5c0c787b2	871d6753-75a2-4337-8634-59b358515198	4e6e935d-b65b-46f1-9249-41daed1b9098	0da6515c-76a5-4e88-9be6-95285765b6b5
07d13683-15ab-43af-b935-96305febfbce	cec4f110-4127-4f08-9352-43aba5d23ba2	35f4008f-2184-4da4-bcbe-4e3708b9cdff	0da6515c-76a5-4e88-9be6-95285765b6b5
4a80281b-cb02-4fad-91c3-2f733ece00dc	468aa2df-fbab-4528-8b78-022aa90a367d	025b7098-ec6a-44b4-82ad-4f61beaaa60b	0da6515c-76a5-4e88-9be6-95285765b6b5
68b0a656-b1e2-43ab-aa70-ce7840f343cc	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	26134ac2-6442-438f-9ca5-35033641d7ff	0679d8f3-cf0b-41b3-a155-23003d46d4e0
74f9a451-ee9a-47ac-a1ad-6f7292d1b1bc	f25fb2d6-b95a-4747-bfa5-44204da1d38c	a950de6f-4c1c-42c6-ac82-03b517212659	6767bf50-d062-490e-ad9c-d2c509897f06
bc0bbd78-0f0a-4a31-9859-3a8bab13ab2a	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	0679d8f3-cf0b-41b3-a155-23003d46d4e0
7f27741b-6bca-4b1c-8b9f-ab93b3e056a6	caf137d3-2747-4871-af7b-c3e12fc1ed73	65a72256-b6bb-4ff3-9429-56ed4a624ce6	0da6515c-76a5-4e88-9be6-95285765b6b5
6e8c8766-c808-4e28-8837-517ad7efbeb0	871d6753-75a2-4337-8634-59b358515198	f299f552-6732-49fa-81bf-d933096b0940	0da6515c-76a5-4e88-9be6-95285765b6b5
c7eae8a9-1d92-46be-ac1f-84cd51a61cf1	871d6753-75a2-4337-8634-59b358515198	c1db3583-fd26-46b7-83de-c7bad9e25c62	0da6515c-76a5-4e88-9be6-95285765b6b5
02e90a78-7f49-4fd0-8eff-9c4b4c9965c1	5a5eaa7e-0491-43f6-894e-5185af3d0278	0e52bdb5-04f8-40de-80fd-80618c91424e	0679d8f3-cf0b-41b3-a155-23003d46d4e0
ab716647-1e08-4197-89b3-8ddfc6b08f9d	c03c6bc7-94ed-4b78-95ca-a1c226cd8172	0e52bdb5-04f8-40de-80fd-80618c91424e	0679d8f3-cf0b-41b3-a155-23003d46d4e0
6b1deaf2-ece7-4d69-8cd5-45592397e4fc	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	750c27ea-0fd0-4e8b-b201-a5be7c02ed3f	0da6515c-76a5-4e88-9be6-95285765b6b5
a630b4c5-a4d3-4486-bd4d-e5229f2158e8	2f4974ff-e337-4876-b3fc-ae22dacb51f3	e1f7bd4b-2d5e-4cb6-9ecc-4895eb522712	0da6515c-76a5-4e88-9be6-95285765b6b5
f0ad6d7d-c22b-4cd5-8b98-395160d79e92	98b78c0b-7c84-40e9-89a9-e3d5be663124	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	c0052f35-19b5-43f1-b748-ce552607185a
583f3916-8bbd-4062-a7d1-112cb31b479d	228ae309-5819-4832-8f88-ada492696d5b	d66dc7a6-7d07-4345-9f9d-8f6fd171a215	0da6515c-76a5-4e88-9be6-95285765b6b5
14df023c-0865-4709-8682-b106a20b80a4	7d11af96-8b2a-4fd7-a334-17631d54d810	2ee1d523-196c-4aae-ba27-399aee8ea20a	0da6515c-76a5-4e88-9be6-95285765b6b5
e2d6d0a1-b514-4a51-9074-37265bf6fa00	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	f299f552-6732-49fa-81bf-d933096b0940	0da6515c-76a5-4e88-9be6-95285765b6b5
e8bbac61-e47e-47fa-a0cb-7b0c0836c8b8	80957de6-bf2b-49c1-9665-4275d4274b5f	fa2ef026-ac3c-455c-943f-566e962ed647	0da6515c-76a5-4e88-9be6-95285765b6b5
a6b2a994-01ff-4ec9-b660-e5d4cad9e2e8	5a5eaa7e-0491-43f6-894e-5185af3d0278	5fbc7965-2dd2-4ab8-bb1a-34f5de39fca6	0679d8f3-cf0b-41b3-a155-23003d46d4e0
6cde34b2-7a94-49e1-87ba-a0bdcaaf43ee	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	5a3ded33-9f56-4782-807a-c28946324150	0da6515c-76a5-4e88-9be6-95285765b6b5
d71febf7-f60c-43f6-a82a-9021f39ee12d	2f4974ff-e337-4876-b3fc-ae22dacb51f3	a7af1890-2f9d-43ca-8bc8-bed8d792f07d	0da6515c-76a5-4e88-9be6-95285765b6b5
2a8dc6e2-abce-43a4-bebb-d2c9b6a66357	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	845e7141-0ab4-4a45-8335-3221b23662d1	0da6515c-76a5-4e88-9be6-95285765b6b5
b6777155-2d4e-48c5-be85-f328aa242bf7	2f4974ff-e337-4876-b3fc-ae22dacb51f3	845e7141-0ab4-4a45-8335-3221b23662d1	0da6515c-76a5-4e88-9be6-95285765b6b5
cc4ce5db-9aca-48f0-a97e-c0af5843c7f3	c03c6bc7-94ed-4b78-95ca-a1c226cd8172	5fbc7965-2dd2-4ab8-bb1a-34f5de39fca6	0679d8f3-cf0b-41b3-a155-23003d46d4e0
4bd551a5-23a5-4260-9fca-637ddbd1e5c2	03b355ed-0463-400a-89bc-981d9f0d4f9b	d3baa782-8463-4fe3-94e1-cd1f4bceb782	0679d8f3-cf0b-41b3-a155-23003d46d4e0
5edffff5-7a8d-4ceb-a46b-7d1062342e79	247f9712-be2f-4180-bff7-cfecb26235ef	8900d5a9-54b2-40a2-9f3f-cce625a528ee	0679d8f3-cf0b-41b3-a155-23003d46d4e0
46f93754-7c1b-4355-bb85-c3bb2ac79a94	2f4974ff-e337-4876-b3fc-ae22dacb51f3	8fcb18b8-7e3b-4677-9374-127079f920ca	0da6515c-76a5-4e88-9be6-95285765b6b5
0057e322-4801-4f03-8660-2a70fd564785	caf137d3-2747-4871-af7b-c3e12fc1ed73	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	0da6515c-76a5-4e88-9be6-95285765b6b5
7283cdee-2bec-40a4-ac23-568ec5278884	2f4974ff-e337-4876-b3fc-ae22dacb51f3	5a3ded33-9f56-4782-807a-c28946324150	0da6515c-76a5-4e88-9be6-95285765b6b5
dac4ceb6-3a4f-4c45-a9f6-2872b7291339	228ae309-5819-4832-8f88-ada492696d5b	8fcb18b8-7e3b-4677-9374-127079f920ca	0da6515c-76a5-4e88-9be6-95285765b6b5
fc2d9aef-1811-4f83-b175-3a7942a206fb	228ae309-5819-4832-8f88-ada492696d5b	35f4008f-2184-4da4-bcbe-4e3708b9cdff	0da6515c-76a5-4e88-9be6-95285765b6b5
4b5c49dc-d057-4174-89b6-ed572be55b5d	cec4f110-4127-4f08-9352-43aba5d23ba2	d66dc7a6-7d07-4345-9f9d-8f6fd171a215	0da6515c-76a5-4e88-9be6-95285765b6b5
83ad5fe8-4978-4992-a2a0-6e84530b2813	871d6753-75a2-4337-8634-59b358515198	645a114b-23c4-45c0-a0e5-0837dd9a6c00	0da6515c-76a5-4e88-9be6-95285765b6b5
b40a1d4c-9f05-49fb-ac64-6dad4828c8f5	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	1e395270-3966-4eb2-87c7-7d4fd68343c4	0679d8f3-cf0b-41b3-a155-23003d46d4e0
37b10dbe-0dfd-4c37-9bac-176a239ac866	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	7e8cbcce-a249-4712-9998-686db7dde626	6767bf50-d062-490e-ad9c-d2c509897f06
9551bf2f-4e96-40d9-b43e-e1128a1dc298	5a5eaa7e-0491-43f6-894e-5185af3d0278	b8fb61ef-eada-4879-af1a-e7880c4a60ee	0679d8f3-cf0b-41b3-a155-23003d46d4e0
22786d6e-9d27-4de5-b40a-004d2118670a	c03c6bc7-94ed-4b78-95ca-a1c226cd8172	b8fb61ef-eada-4879-af1a-e7880c4a60ee	0679d8f3-cf0b-41b3-a155-23003d46d4e0
a9869ee2-7538-4b49-ad1e-3f0369bfb33a	247f9712-be2f-4180-bff7-cfecb26235ef	47db4b12-f520-4a04-8bff-eaff63890851	0679d8f3-cf0b-41b3-a155-23003d46d4e0
05f71f98-4327-4af5-90ad-7ab153f1027b	638fe9ee-3398-40ef-9abd-cdbaae86f80d	b28b1695-88ab-4c7f-8bdd-fc306ba814e8	0679d8f3-cf0b-41b3-a155-23003d46d4e0
7849c571-fa5a-4973-8283-1414eda1c65a	ef44461c-c577-4995-a551-342c7826d699	918592ab-f81e-4eaf-8e90-087e1c599f97	0679d8f3-cf0b-41b3-a155-23003d46d4e0
18de5280-88ae-4b64-89d0-fbf27eef82a3	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	c1db3583-fd26-46b7-83de-c7bad9e25c62	0679d8f3-cf0b-41b3-a155-23003d46d4e0
7a58c910-a8de-4ff1-9625-1756f7b7ff7e	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	d3baa782-8463-4fe3-94e1-cd1f4bceb782	6767bf50-d062-490e-ad9c-d2c509897f06
b4bd1768-ed85-4a04-87a0-fd591cd6244b	9d52f768-53ee-4eef-855f-6ce3564f2f12	c1db3583-fd26-46b7-83de-c7bad9e25c62	6767bf50-d062-490e-ad9c-d2c509897f06
c9b26002-dc6e-4032-acae-0dda19ffbccf	92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	645a114b-23c4-45c0-a0e5-0837dd9a6c00	0679d8f3-cf0b-41b3-a155-23003d46d4e0
026f04b5-8c79-4fb0-b929-4c3f245be600	5a55b8dd-ef3c-409d-bfce-78993bf72f5b	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	0679d8f3-cf0b-41b3-a155-23003d46d4e0
db086c24-0a64-4e50-b532-2c048c253555	03b355ed-0463-400a-89bc-981d9f0d4f9b	7e8cbcce-a249-4712-9998-686db7dde626	0679d8f3-cf0b-41b3-a155-23003d46d4e0
907ec481-e238-4af3-a13a-b2bf971402eb	92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	4e6e935d-b65b-46f1-9249-41daed1b9098	0679d8f3-cf0b-41b3-a155-23003d46d4e0
e87e2e6b-13b3-4696-afd4-d99845b74a55	9276b966-5be0-4721-8d12-fc25a9dab1db	9b1c642d-4d43-4a21-abb7-e669c69d09c1	0679d8f3-cf0b-41b3-a155-23003d46d4e0
7abe36e8-20da-4d3f-a97a-a9fa4ba04d40	393dc9f9-9952-465d-aca0-30a1669357a2	5c384e6a-2b3c-48e4-9361-6aebaddb1827	0679d8f3-cf0b-41b3-a155-23003d46d4e0
30ecff75-60a0-4919-b9ca-24ed7f6f37f3	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	0263d371-e919-4229-8083-1f6cea95e5e5	0679d8f3-cf0b-41b3-a155-23003d46d4e0
75df0065-f683-4c62-9d5f-f2b3c99b64d9	d3301649-e6bf-4ecf-978c-75470ea696ce	8900d5a9-54b2-40a2-9f3f-cce625a528ee	6767bf50-d062-490e-ad9c-d2c509897f06
bc7614be-75b0-4922-aecd-9ba276fb7073	393dc9f9-9952-465d-aca0-30a1669357a2	5c384e6a-2b3c-48e4-9361-6aebaddb1827	6767bf50-d062-490e-ad9c-d2c509897f06
af94febc-58d0-4c8e-8e96-d57dcbc685fa	d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	918592ab-f81e-4eaf-8e90-087e1c599f97	6767bf50-d062-490e-ad9c-d2c509897f06
71d11225-10a7-4653-a5f6-120193d5f1e2	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	1e395270-3966-4eb2-87c7-7d4fd68343c4	6767bf50-d062-490e-ad9c-d2c509897f06
361f837c-ea97-496d-8a27-cc88338f34d2	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	645a114b-23c4-45c0-a0e5-0837dd9a6c00	6767bf50-d062-490e-ad9c-d2c509897f06
93d55e63-7b34-487e-bb9f-7b394e3ddd42	9276b966-5be0-4721-8d12-fc25a9dab1db	9b1c642d-4d43-4a21-abb7-e669c69d09c1	6767bf50-d062-490e-ad9c-d2c509897f06
d6a1c24c-d2bf-4388-9b09-93b3ab53d43d	8afd904f-bde4-487d-8b44-2b100bd8b5ca	0263d371-e919-4229-8083-1f6cea95e5e5	c0052f35-19b5-43f1-b748-ce552607185a
3dd714a0-fe97-4c3a-85b7-a5fd1024d799	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	26134ac2-6442-438f-9ca5-35033641d7ff	6767bf50-d062-490e-ad9c-d2c509897f06
4fe8f42f-e07d-40ae-9885-78bffe2b8418	9fc4d0b7-b409-4e58-9679-d16a809ff257	8ecf7006-4bac-4c83-8b4a-02aa54854e37	6767bf50-d062-490e-ad9c-d2c509897f06
4f3b6ccf-e6cd-408c-b510-0e5e61191ad5	abcb78a2-bf68-4647-833f-8a24b5ca71ca	ff846b42-333f-463c-85db-098ca7d37491	6767bf50-d062-490e-ad9c-d2c509897f06
798ad9b9-49b8-4a9e-b589-7981ca0dce11	75809934-e2ba-4825-a02a-1e0b3d4e2d94	ff846b42-333f-463c-85db-098ca7d37491	6767bf50-d062-490e-ad9c-d2c509897f06
502fb658-8d88-4c66-9b50-a7a1d40c1043	2ee31754-55bb-4cdf-8347-e311858e816c	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	6767bf50-d062-490e-ad9c-d2c509897f06
6df66653-afd6-4393-a2e2-8c8524656dd4	5bd9c61b-298b-4eda-a941-ea9236c44868	0263d371-e919-4229-8083-1f6cea95e5e5	6767bf50-d062-490e-ad9c-d2c509897f06
3dfa7e5c-49a3-4277-ab3a-c8f8a96562df	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	26134ac2-6442-438f-9ca5-35033641d7ff	c0052f35-19b5-43f1-b748-ce552607185a
0d51b41b-d227-4e4e-a6d5-966105b95f1e	2ee31754-55bb-4cdf-8347-e311858e816c	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	c0052f35-19b5-43f1-b748-ce552607185a
9f79406f-593f-4cce-83d1-f50e8a98d1bc	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	1e395270-3966-4eb2-87c7-7d4fd68343c4	c0052f35-19b5-43f1-b748-ce552607185a
624f89da-3ee8-48e0-bb28-838d8c3b257a	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	645a114b-23c4-45c0-a0e5-0837dd9a6c00	c0052f35-19b5-43f1-b748-ce552607185a
e3513f10-a2d3-46f1-9600-c9470651f99e	d3301649-e6bf-4ecf-978c-75470ea696ce	8900d5a9-54b2-40a2-9f3f-cce625a528ee	c0052f35-19b5-43f1-b748-ce552607185a
0dec7363-5e99-498e-8714-1af8a5d41ce5	468aa2df-fbab-4528-8b78-022aa90a367d	025b7098-ec6a-44b4-82ad-4f61beaaa60b	0679d8f3-cf0b-41b3-a155-23003d46d4e0
0ae5e186-e912-42ce-ae6f-30e3f5bca47b	03b355ed-0463-400a-89bc-981d9f0d4f9b	9f27386f-c472-4985-bf2b-9bb5d57e0800	0679d8f3-cf0b-41b3-a155-23003d46d4e0
9cb97381-6a28-4d44-9a8c-f9b2665742c7	98b78c0b-7c84-40e9-89a9-e3d5be663124	a2b6a73f-cce6-4588-9ce5-d5a9ff602b9d	0da6515c-76a5-4e88-9be6-95285765b6b5
f8544eb8-26e6-4cf3-b85c-d11932a66afa	2ee31754-55bb-4cdf-8347-e311858e816c	8ecf7006-4bac-4c83-8b4a-02aa54854e37	c0052f35-19b5-43f1-b748-ce552607185a
c7be60c0-00ee-4617-8ce8-5c8c550ad8d3	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	c1db3583-fd26-46b7-83de-c7bad9e25c62	c0052f35-19b5-43f1-b748-ce552607185a
ef57970d-b8f5-4e4e-aa31-489ad07b0ab8	d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	918592ab-f81e-4eaf-8e90-087e1c599f97	c0052f35-19b5-43f1-b748-ce552607185a
b821d282-4fc6-4cbf-bd86-df43595131db	9276b966-5be0-4721-8d12-fc25a9dab1db	9b1c642d-4d43-4a21-abb7-e669c69d09c1	c0052f35-19b5-43f1-b748-ce552607185a
dd0363e7-30a1-4356-871b-790c3daeed0b	abcb78a2-bf68-4647-833f-8a24b5ca71ca	ff846b42-333f-463c-85db-098ca7d37491	c0052f35-19b5-43f1-b748-ce552607185a
73b8249e-8bf6-41d8-8635-49dd4a225220	75809934-e2ba-4825-a02a-1e0b3d4e2d94	ff846b42-333f-463c-85db-098ca7d37491	c0052f35-19b5-43f1-b748-ce552607185a
8fe87a6e-2929-4475-8455-d8ed74bab227	393dc9f9-9952-465d-aca0-30a1669357a2	5c384e6a-2b3c-48e4-9361-6aebaddb1827	c0052f35-19b5-43f1-b748-ce552607185a
c3b09ad8-c887-4221-afd1-022475c4c1d7	f25fb2d6-b95a-4747-bfa5-44204da1d38c	a950de6f-4c1c-42c6-ac82-03b517212659	c0052f35-19b5-43f1-b748-ce552607185a
cbc8539a-eef8-4038-8d9b-36cbd957d96b	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	d3baa782-8463-4fe3-94e1-cd1f4bceb782	c0052f35-19b5-43f1-b748-ce552607185a
e217fca5-e064-47fc-8cb3-3b8af8e585de	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	7e8cbcce-a249-4712-9998-686db7dde626	c0052f35-19b5-43f1-b748-ce552607185a
100ec0e3-69bb-475d-bdb5-99c8eb649424	03b355ed-0463-400a-89bc-981d9f0d4f9b	7e8cbcce-a249-4712-9998-686db7dde626	9449fa9a-b188-41e4-a1bd-f03f8695596b
53d92f83-19c0-4088-b638-28d36b948831	d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	918592ab-f81e-4eaf-8e90-087e1c599f97	9449fa9a-b188-41e4-a1bd-f03f8695596b
f00cc742-688c-4ed2-b94d-bb7304a12118	9276b966-5be0-4721-8d12-fc25a9dab1db	9b1c642d-4d43-4a21-abb7-e669c69d09c1	9449fa9a-b188-41e4-a1bd-f03f8695596b
aabce431-a32d-4aa8-b24f-e89187de56f9	abcb78a2-bf68-4647-833f-8a24b5ca71ca	ff846b42-333f-463c-85db-098ca7d37491	9449fa9a-b188-41e4-a1bd-f03f8695596b
587628c0-d80f-49ab-8ad6-e38553b7ab09	75809934-e2ba-4825-a02a-1e0b3d4e2d94	ff846b42-333f-463c-85db-098ca7d37491	9449fa9a-b188-41e4-a1bd-f03f8695596b
69c0379e-ced3-4e56-98d2-9e3352c6a503	d3301649-e6bf-4ecf-978c-75470ea696ce	c1db3583-fd26-46b7-83de-c7bad9e25c62	9449fa9a-b188-41e4-a1bd-f03f8695596b
6a2372ed-70cf-46b1-8057-64076e04533f	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	d3baa782-8463-4fe3-94e1-cd1f4bceb782	9449fa9a-b188-41e4-a1bd-f03f8695596b
41a99dbd-0f79-464d-9713-17b4bc6d5c2d	2ee31754-55bb-4cdf-8347-e311858e816c	8ecf7006-4bac-4c83-8b4a-02aa54854e37	9449fa9a-b188-41e4-a1bd-f03f8695596b
598f2d54-a600-437c-998b-e9804823cab3	9fc4d0b7-b409-4e58-9679-d16a809ff257	8ecf7006-4bac-4c83-8b4a-02aa54854e37	9449fa9a-b188-41e4-a1bd-f03f8695596b
ad977523-6912-45b3-8da4-8b34dd47f949	2ee31754-55bb-4cdf-8347-e311858e816c	ddefb7bd-ac9c-4b24-b700-ab0c476c4f0a	9449fa9a-b188-41e4-a1bd-f03f8695596b
1a8de39c-8c37-4b43-bfa3-9ebdaccd451c	393dc9f9-9952-465d-aca0-30a1669357a2	5c384e6a-2b3c-48e4-9361-6aebaddb1827	9449fa9a-b188-41e4-a1bd-f03f8695596b
7b3984ed-d4c7-49d9-855e-d2086561fb56	f25fb2d6-b95a-4747-bfa5-44204da1d38c	a950de6f-4c1c-42c6-ac82-03b517212659	9449fa9a-b188-41e4-a1bd-f03f8695596b
00325786-5e01-4e27-a092-625e1d760d1e	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	26134ac2-6442-438f-9ca5-35033641d7ff	9449fa9a-b188-41e4-a1bd-f03f8695596b
18e8415e-666a-4a0d-acb5-a531800ee591	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	1e395270-3966-4eb2-87c7-7d4fd68343c4	9449fa9a-b188-41e4-a1bd-f03f8695596b
d2572952-dde3-4863-99a8-5e36247f546f	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	645a114b-23c4-45c0-a0e5-0837dd9a6c00	9449fa9a-b188-41e4-a1bd-f03f8695596b
fe2d5e66-f9af-4aaf-a09d-9c1e747123db	d3301649-e6bf-4ecf-978c-75470ea696ce	8900d5a9-54b2-40a2-9f3f-cce625a528ee	9449fa9a-b188-41e4-a1bd-f03f8695596b
aaab44c1-743d-4c50-a557-01c26347d1c6	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	0263d371-e919-4229-8083-1f6cea95e5e5	9449fa9a-b188-41e4-a1bd-f03f8695596b
\.
--
-- Data for Name: terms; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.terms (id, name, school_year, start_date, end_date, created_at) FROM stdin;
39589429-fa61-4878-969a-1f56718909cf	�x�`l28 Al>:	2025/2026	2025-09-15	2026-01-30	2026-05-09 11:47:06.074832+00
3e3d133d-0207-48b6-acc5-e6c7cb4be38e	��>l8 Al>:	2025/2026	2026-02-03	2026-06-30	2026-05-09 11:48:47.770231+00
\.
--
-- Data for Name: user_roles; Type: TABLE DATA; Schema: public; Owner: -
--
COPY public.user_roles (id, user_id, role, created_at) FROM stdin;
f4a4652e-f1f3-4eff-a5b3-89f6304f2d8a	5b9482ab-6fa4-40b6-960a-a1b58e43ba45	admin	2026-05-10 17:34:25.424082+00
8fc8ff59-0cd6-46a3-8c2c-4f1c2dff8aae	3556f553-eed0-4357-920a-a2636c58fd95	teacher	2026-04-28 18:20:06.269045+00
d6dfa9d3-6616-4e9e-ad28-22d732198f18	29e98a3c-b796-43c7-ad4c-2ff2b0cf325f	teacher	2026-04-28 18:20:10.179527+00
610afc4c-44fa-44f2-a033-2fbc6539a5f5	eee3eabe-b6c0-4f0b-8467-59241b90ccb1	admin	2026-04-28 18:25:28.248391+00
bff0338c-5beb-4cae-bb29-66a12440eda4	98b78c0b-7c84-40e9-89a9-e3d5be663124	teacher	2026-04-28 18:40:12.875039+00
99dd5a98-941e-487b-a337-c9c0df7950ec	9de540c3-e075-4298-8b11-ab905fe95afd	student	2026-04-28 18:59:19.458436+00
f94557a9-beb8-4c68-8983-93222a6e6469	ff2f431f-9c9c-472c-b0dc-3c702fda5701	student	2026-04-28 18:59:22.564179+00
21c37a1b-d946-4c25-98c5-8450b1cdc200	d57dda76-5457-4047-994f-b1400ae7134e	student	2026-04-28 18:59:30.311203+00
7f59e18d-7fa2-4834-b407-d024d2e9ac54	eee3eabe-b6c0-4f0b-8467-59241b90ccb1	teacher	2026-05-07 19:55:25.744435+00
1b1d72aa-bbde-48b9-bc66-30338c466edf	2f4974ff-e337-4876-b3fc-ae22dacb51f3	teacher	2026-05-08 18:26:04.233187+00
570466c5-3b73-4d43-8ef3-e8498c156d45	caf137d3-2747-4871-af7b-c3e12fc1ed73	teacher	2026-05-09 11:27:34.210933+00
f7e18a35-eb1e-4688-bcb8-0abe6cabe89a	871d6753-75a2-4337-8634-59b358515198	teacher	2026-05-09 11:28:18.042354+00
eeced44d-8069-4661-a25b-7c7633f58d3d	a4bacf44-c1b3-4a27-99aa-30fc2c3c30c4	teacher	2026-05-09 11:29:12.432518+00
4d53345f-eab4-4412-a56d-f0931bf3d5e4	468aa2df-fbab-4528-8b78-022aa90a367d	teacher	2026-05-09 11:29:56.955624+00
0ea8a4a4-74d0-41c7-b024-e8206f61c0f2	9d3617cc-b602-422f-9846-a051964d708f	teacher	2026-05-09 11:30:34.566728+00
0f97ca75-5d8e-490d-97ff-8e347fc01708	3a8f8858-d586-4d30-adf4-6a6af4cfd12a	teacher	2026-05-09 11:31:09.764445+00
a7ffb79c-a29c-4a6f-aa89-26d136720cd6	1e1ef185-bdcf-4673-90f8-0d9b0bc8958a	teacher	2026-05-09 11:31:47.830167+00
f475fc10-cab4-48b2-8e5d-5095700fb2e4	7d11af96-8b2a-4fd7-a334-17631d54d810	teacher	2026-05-09 11:32:30.517881+00
6b42a70f-fb3b-4f4d-8693-1ad555b67924	228ae309-5819-4832-8f88-ada492696d5b	teacher	2026-05-09 11:33:08.258719+00
3be461aa-b856-408e-831e-42621c182706	80957de6-bf2b-49c1-9665-4275d4274b5f	teacher	2026-05-09 11:33:41.515204+00
f4f0e302-0c75-4597-b083-b4008a16a9cf	cec4f110-4127-4f08-9352-43aba5d23ba2	teacher	2026-05-09 11:34:32.35132+00
6a4290b5-6d27-4789-a048-b51d5a821229	caf137d3-2747-4871-af7b-c3e12fc1ed73	admin	2026-05-09 17:18:27.644704+00
98ef73c3-6f94-437a-bc38-09542f056591	7d11af96-8b2a-4fd7-a334-17631d54d810	admin	2026-05-09 17:18:34.273254+00
6e684a1d-bc94-40b5-a032-42ce89804223	5bb34209-4843-43b6-a06b-afba0075b9d6	student	2026-05-09 19:49:36.375538+00
5e689dba-d8b7-4079-ae7d-ada8a0317e92	f50b9029-3588-4696-b340-abd0aaf630ca	student	2026-05-09 19:49:37.766437+00
c772fa69-bd15-4bc0-bcfc-29c3905b630f	5a5eaa7e-0491-43f6-894e-5185af3d0278	teacher	2026-05-10 17:02:36.277882+00
c29372d6-bb5a-4ea1-9ece-411b43f764d0	c03c6bc7-94ed-4b78-95ca-a1c226cd8172	teacher	2026-05-10 17:03:35.308073+00
d9129c56-343b-4fc5-a1c0-faa661587bc8	638fe9ee-3398-40ef-9abd-cdbaae86f80d	teacher	2026-05-10 17:04:08.579267+00
b7ecd17e-56c1-4c89-a7c7-304cd4ee8043	03b355ed-0463-400a-89bc-981d9f0d4f9b	teacher	2026-05-10 17:05:10.014664+00
76954495-fa01-42f3-82a0-bbd80a3462d0	c3b0e1d0-f5d4-4dc6-a2f7-650be4f02bba	teacher	2026-05-10 17:05:43.170599+00
0b8aa1b6-9056-4e22-8e62-3a6133185e40	393dc9f9-9952-465d-aca0-30a1669357a2	teacher	2026-05-10 17:06:33.106835+00
04902a3e-72e8-47cd-a861-819b06952662	d3301649-e6bf-4ecf-978c-75470ea696ce	teacher	2026-05-10 17:07:04.898856+00
b97ee9a2-9c4f-465f-8d53-f2a54ceb34a7	e697f9da-4cbf-4e8b-8a1a-7b3a69a04755	teacher	2026-05-10 17:07:45.594416+00
6681646c-a937-4901-9be1-8f40ea13dda5	ef44461c-c577-4995-a551-342c7826d699	teacher	2026-05-10 17:08:19.19494+00
c493243a-7331-4329-a576-9e63d8e74627	247f9712-be2f-4180-bff7-cfecb26235ef	teacher	2026-05-10 17:09:45.339925+00
2cbf7f62-00e6-41ef-86a0-12576b2cb8a2	6978c227-d3b0-4417-85bc-87cbaf854886	teacher	2026-05-10 17:10:19.501738+00
68e508ed-c524-4a46-9094-5cb5a6b819af	d726e4f4-1ee0-4fd7-8acf-d70e3a6d610d	teacher	2026-05-10 17:10:49.370102+00
4ea78b95-9dd8-424c-acdd-3441374777fb	5c7130e8-d94c-45be-8f40-bd9aa10df333	teacher	2026-05-10 17:11:31.976696+00
6e5e1392-b58a-4ba1-8e59-c884fcf0d5f3	5bd9c61b-298b-4eda-a941-ea9236c44868	teacher	2026-05-10 17:12:09.326709+00
3d9c9bca-a07e-482c-82f7-c68917e03b11	6c1f838b-7293-4899-b506-780737021f0a	teacher	2026-05-10 17:13:05.432324+00
c16472d1-44b3-4426-893d-07541a31d142	abcb78a2-bf68-4647-833f-8a24b5ca71ca	teacher	2026-05-10 17:13:42.979329+00
9ad4f662-a106-4e8e-b9c5-915f155c7077	9b0b6a86-e3df-4ff5-ba37-c0d6f706dae2	teacher	2026-05-10 17:14:16.249115+00
51869755-298d-483d-97c8-79632a284240	0ce08bc6-5c21-429c-b9a5-2a901a6c0ee8	teacher	2026-05-10 17:14:50.641987+00
dd9ba04f-0bf3-4a32-897b-0b6d097c6f2d	f1c48b7c-5887-49ea-9dd7-421c8eb40b2c	teacher	2026-05-10 17:15:20.717119+00
410ca7aa-6da2-42c5-911e-b0ee503628f5	4288a7c8-6dd3-45b0-85f8-62eeb18ffbc4	teacher	2026-05-10 17:15:55.075892+00
97213ab4-2dc0-45c0-be61-cc03fa19068d	ad3e5330-529f-4119-910e-97b80a058560	teacher	2026-05-10 17:16:39.424749+00
2d812754-7962-426b-a213-b2a740736fb0	1b449e92-0c33-4a2b-8571-f71b355c5a6f	teacher	2026-05-10 17:17:12.801323+00
852d5538-0b92-4ec2-92f9-23907a7c9053	c499b997-82ee-4b8a-84c1-75bccdfd6222	teacher	2026-05-10 17:17:45.752301+00
c189b761-c919-4c6c-aa59-72f67e4b2b6c	a165853c-8ffb-4152-931e-4bb58650bbf6	teacher	2026-05-10 17:18:16.623127+00
3608f5df-4e64-4aed-a6db-2aa89716439a	8afd904f-bde4-487d-8b44-2b100bd8b5ca	teacher	2026-05-10 17:18:50.778335+00
ed07f00e-8cad-47e2-9422-8f6a59f3bba5	fa261d69-bb62-4e9b-85e6-a6124a2e3802	teacher	2026-05-10 17:19:38.848557+00
d5a5f794-f6c8-451a-837c-a06ba54534bc	9276b966-5be0-4721-8d12-fc25a9dab1db	teacher	2026-05-10 17:20:36.040994+00
054fd699-b5e6-45c6-8747-95c81f2599bf	d8a6af85-ae1d-4c77-8150-b6248bc8bdb8	teacher	2026-05-10 17:21:04.492165+00
8e65ec4d-024c-46ae-a10c-725da1b8f06c	619e5ade-a9bc-4a3b-be71-911c6116ad38	teacher	2026-05-10 17:21:38.55126+00
af1ee775-e0df-4f21-88bf-082ea77051a9	189cd9fc-f716-4fb9-84eb-60f8dedc9927	teacher	2026-05-10 17:22:10.643357+00
1ba2dddd-ab23-4435-a2cd-7491003c8d19	67353d39-3b94-49e4-8e42-3a0aeb555685	teacher	2026-05-10 17:22:49.104524+00
d624c2dc-0361-4428-b740-a4b273ef6693	92cc3b18-28f6-4e3e-8eda-2b4e363e12e9	teacher	2026-05-10 17:23:16.225121+00
cb2649ec-4e45-4a58-bb67-22d4f759b61f	793c9ca6-2422-43b3-ae42-0d650f032ea7	teacher	2026-05-10 17:23:55.382897+00
63eb9b37-2135-4d04-8162-6b163d1363e2	9d52f768-53ee-4eef-855f-6ce3564f2f12	teacher	2026-05-10 17:24:24.13309+00
cca855c3-7478-4b75-91e4-6f540ed1a99e	bed48b25-7f81-4eb8-b3d4-d75ba9aceed9	teacher	2026-05-10 17:24:53.403187+00
2a2b09cd-189e-4763-b4e6-7ec606ced0d3	5ef97d4b-96f9-496b-af6b-db6106c6c23f	teacher	2026-05-10 17:25:27.48371+00
84bfa510-13ed-4986-8449-2e924a780be4	6df69d14-918e-4bf8-b4c3-eb953c2f6d8d	teacher	2026-05-10 17:26:08.405564+00
56c9d92a-9830-46fb-b999-9124db6092a4	2ee31754-55bb-4cdf-8347-e311858e816c	teacher	2026-05-10 17:26:32.70235+00
9c5b28fe-0a66-4022-b714-aeebec268665	78cceb6f-e4ca-4848-b842-bde64d286416	teacher	2026-05-10 17:27:03.607928+00
23577cf0-22f3-4f32-9f3e-b363a3978bb9	9fc4d0b7-b409-4e58-9679-d16a809ff257	teacher	2026-05-10 17:27:36.042136+00
70489bf0-492c-447e-8188-d6166b812e3b	f25fb2d6-b95a-4747-bfa5-44204da1d38c	teacher	2026-05-10 17:28:07.419928+00
f199ad89-2ec3-4673-b9ef-a17ced39844c	75027e60-07b9-4999-a54e-a83fa794d97b	teacher	2026-05-10 17:28:35.010457+00
9cb69209-e899-4cbe-818e-34d817777327	5a55b8dd-ef3c-409d-bfce-78993bf72f5b	teacher	2026-05-10 17:37:41.760786+00
d07d7abc-03d4-4907-9ac1-09e1397af924	f677a0bb-f33b-42f6-b031-424298ede98d	teacher	2026-05-10 17:29:04.952229+00
5b81c5d3-d644-421c-b91b-f940fc989d91	75809934-e2ba-4825-a02a-1e0b3d4e2d94	teacher	2026-05-10 17:29:40.197306+00
29459048-e6df-41e9-b88b-0a27772534a2	ba5eab41-8718-41c6-aa3b-1b480663bb12	admin	2026-05-10 17:34:12.79054+00
\.
--
-- Name: absences absences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.absences
    ADD CONSTRAINT absences_pkey PRIMARY KEY (id);
--
-- Name: classes classes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_pkey PRIMARY KEY (id);
--
-- Name: curriculum_topics curriculum_topics_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.curriculum_topics
    ADD CONSTRAINT curriculum_topics_pkey PRIMARY KEY (id);
--
-- Name: grades grades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.grades
    ADD CONSTRAINT grades_pkey PRIMARY KEY (id);
--
-- Name: holidays holidays_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.holidays
    ADD CONSTRAINT holidays_pkey PRIMARY KEY (id);
--
-- Name: homework homework_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework
    ADD CONSTRAINT homework_pkey PRIMARY KEY (id);
--
-- Name: homework_submissions homework_submissions_homework_id_student_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework_submissions
    ADD CONSTRAINT homework_submissions_homework_id_student_id_key UNIQUE (homework_id, student_id);
--
-- Name: homework_submissions homework_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework_submissions
    ADD CONSTRAINT homework_submissions_pkey PRIMARY KEY (id);
--
-- Name: homework_submissions homework_submissions_unique; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework_submissions
    ADD CONSTRAINT homework_submissions_unique UNIQUE (homework_id, student_id);
--
-- Name: lessons lessons_class_id_subject_id_date_period_key; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.lessons
    ADD CONSTRAINT lessons_class_id_subject_id_date_period_key UNIQUE (class_id, subject_id, date, period);
--
-- Name: lessons lessons_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.lessons
    ADD CONSTRAINT lessons_pkey PRIMARY KEY (id);
--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);
--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);
--
-- Name: remarks remarks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.remarks
    ADD CONSTRAINT remarks_pkey PRIMARY KEY (id);
--
-- Name: schedule schedule_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.schedule
    ADD CONSTRAINT schedule_pkey PRIMARY KEY (id);
--
-- Name: schedule schedule_unique; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.schedule
    ADD CONSTRAINT schedule_unique UNIQUE (class_id, day_of_week, period);
--
-- Name: students students_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_pkey PRIMARY KEY (id);
--
-- Name: students students_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_user_id_key UNIQUE (user_id);
--
-- Name: subjects subjects_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_name_key UNIQUE (name);
--
-- Name: subjects subjects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_pkey PRIMARY KEY (id);
--
-- Name: teacher_subjects teacher_subjects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.teacher_subjects
    ADD CONSTRAINT teacher_subjects_pkey PRIMARY KEY (id);
--
-- Name: teacher_subjects teacher_subjects_teacher_id_subject_id_class_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.teacher_subjects
    ADD CONSTRAINT teacher_subjects_teacher_id_subject_id_class_id_key UNIQUE (teacher_id, subject_id, class_id);
--
-- Name: teacher_subjects teacher_subjects_unique; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.teacher_subjects
    ADD CONSTRAINT teacher_subjects_unique UNIQUE (teacher_id, subject_id, class_id);
--
-- Name: terms terms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.terms
    ADD CONSTRAINT terms_pkey PRIMARY KEY (id);
--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);
--
-- Name: user_roles user_roles_user_id_role_key; Type: CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);
--
-- Name: idx_absences_student; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_absences_student ON public.absences USING btree (student_id);
--
-- Name: idx_curriculum_topics_class_subject; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_curriculum_topics_class_subject ON public.curriculum_topics USING btree (class_id, subject_id, order_no);
--
-- Name: idx_grades_lesson; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_grades_lesson ON public.grades USING btree (lesson_id);
--
-- Name: idx_grades_student; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_grades_student ON public.grades USING btree (student_id);
--
-- Name: idx_grades_subject; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_grades_subject ON public.grades USING btree (subject_id);
--
-- Name: idx_lessons_teacher_date; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_lessons_teacher_date ON public.lessons USING btree (teacher_id, date);
--
-- Name: idx_lessons_topic_id; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_lessons_topic_id ON public.lessons USING btree (topic_id);
--
-- Name: idx_messages_recipient; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_messages_recipient ON public.messages USING btree (recipient_id);
--
-- Name: idx_messages_sender; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_messages_sender ON public.messages USING btree (sender_id);
--
-- Name: idx_remarks_student; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_remarks_student ON public.remarks USING btree (student_id);
--
-- Name: idx_schedule_class; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_schedule_class ON public.schedule USING btree (class_id);
--
-- Name: idx_schedule_teacher; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_schedule_teacher ON public.schedule USING btree (teacher_id);
--
-- Name: idx_students_class; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_students_class ON public.students USING btree (class_id);
--
-- Name: idx_students_parent; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_students_parent ON public.students USING btree (parent_id);
--
-- Name: idx_teacher_subjects_teacher; Type: INDEX; Schema: public; Owner: -
--
CREATE INDEX idx_teacher_subjects_teacher ON public.teacher_subjects USING btree (teacher_id);
--
-- Name: students_user_id_uniq; Type: INDEX; Schema: public; Owner: -
--
CREATE UNIQUE INDEX students_user_id_uniq ON public.students USING btree (user_id);
--
-- Name: lessons lessons_updated_at; Type: TRIGGER; Schema: public; Owner: -
--
CREATE TRIGGER lessons_updated_at BEFORE UPDATE ON public.lessons FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--
-- Name: profiles profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--
-- Name: curriculum_topics trg_curriculum_topics_updated_at; Type: TRIGGER; Schema: public; Owner: -
--
CREATE TRIGGER trg_curriculum_topics_updated_at BEFORE UPDATE ON public.curriculum_topics FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--
-- Name: absences absences_lesson_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.absences
    ADD CONSTRAINT absences_lesson_id_fkey FOREIGN KEY (lesson_id) REFERENCES public.lessons(id) ON DELETE SET NULL;
--
-- Name: absences absences_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.absences
    ADD CONSTRAINT absences_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: absences absences_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.absences
    ADD CONSTRAINT absences_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE SET NULL;
--
-- Name: absences absences_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.absences
    ADD CONSTRAINT absences_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE SET NULL;
--
-- Name: classes classes_homeroom_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_homeroom_teacher_id_fkey FOREIGN KEY (homeroom_teacher_id) REFERENCES auth.users(id) ON DELETE SET NULL;
--
-- Name: grades grades_lesson_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.grades
    ADD CONSTRAINT grades_lesson_id_fkey FOREIGN KEY (lesson_id) REFERENCES public.lessons(id) ON DELETE SET NULL;
--
-- Name: grades grades_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.grades
    ADD CONSTRAINT grades_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: grades grades_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.grades
    ADD CONSTRAINT grades_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
--
-- Name: grades grades_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.grades
    ADD CONSTRAINT grades_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE SET NULL;
--
-- Name: homework homework_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework
    ADD CONSTRAINT homework_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
--
-- Name: homework homework_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework
    ADD CONSTRAINT homework_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
--
-- Name: homework_submissions homework_submissions_homework_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework_submissions
    ADD CONSTRAINT homework_submissions_homework_id_fkey FOREIGN KEY (homework_id) REFERENCES public.homework(id) ON DELETE CASCADE;
--
-- Name: homework_submissions homework_submissions_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework_submissions
    ADD CONSTRAINT homework_submissions_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: homework homework_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.homework
    ADD CONSTRAINT homework_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: lessons lessons_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.lessons
    ADD CONSTRAINT lessons_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
--
-- Name: lessons lessons_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.lessons
    ADD CONSTRAINT lessons_schedule_id_fkey FOREIGN KEY (schedule_id) REFERENCES public.schedule(id) ON DELETE SET NULL;
--
-- Name: lessons lessons_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.lessons
    ADD CONSTRAINT lessons_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
--
-- Name: lessons lessons_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.lessons
    ADD CONSTRAINT lessons_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
--
-- Name: messages messages_recipient_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: messages messages_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: remarks remarks_lesson_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.remarks
    ADD CONSTRAINT remarks_lesson_id_fkey FOREIGN KEY (lesson_id) REFERENCES public.lessons(id) ON DELETE SET NULL;
--
-- Name: remarks remarks_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.remarks
    ADD CONSTRAINT remarks_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
--
-- Name: remarks remarks_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.remarks
    ADD CONSTRAINT remarks_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE SET NULL;
--
-- Name: remarks remarks_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.remarks
    ADD CONSTRAINT remarks_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
--
-- Name: schedule schedule_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.schedule
    ADD CONSTRAINT schedule_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
--
-- Name: schedule schedule_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.schedule
    ADD CONSTRAINT schedule_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
--
-- Name: schedule schedule_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.schedule
    ADD CONSTRAINT schedule_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE SET NULL;
--
-- Name: students students_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE SET NULL;
--
-- Name: students students_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES auth.users(id) ON DELETE SET NULL;
--
-- Name: students students_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: teacher_subjects teacher_subjects_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.teacher_subjects
    ADD CONSTRAINT teacher_subjects_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
--
-- Name: teacher_subjects teacher_subjects_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.teacher_subjects
    ADD CONSTRAINT teacher_subjects_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(id) ON DELETE CASCADE;
--
-- Name: teacher_subjects teacher_subjects_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.teacher_subjects
    ADD CONSTRAINT teacher_subjects_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--
ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
--
-- Name: classes Admins manage classes; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage classes" ON public.classes TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: curriculum_topics Admins manage curriculum topics; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage curriculum topics" ON public.curriculum_topics TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: holidays Admins manage holidays; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage holidays" ON public.holidays TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: user_roles Admins manage roles; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage roles" ON public.user_roles TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: schedule Admins manage schedule; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage schedule" ON public.schedule TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: students Admins manage students; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage students" ON public.students TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: subjects Admins manage subjects; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage subjects" ON public.subjects TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: teacher_subjects Admins manage teacher subjects; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage teacher subjects" ON public.teacher_subjects TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: terms Admins manage terms; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins manage terms" ON public.terms TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: profiles Admins update any profile; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Admins update any profile" ON public.profiles FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
--
-- Name: profiles Authenticated read profiles; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Authenticated read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
--
-- Name: holidays Everyone reads holidays; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Everyone reads holidays" ON public.holidays FOR SELECT TO authenticated USING (true);
--
-- Name: terms Everyone reads terms; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Everyone reads terms" ON public.terms FOR SELECT TO authenticated USING (true);
--
-- Name: absences Read absences; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read absences" ON public.absences FOR SELECT TO authenticated USING (((student_id = auth.uid()) OR public.is_parent_of(auth.uid(), student_id) OR public.teacher_teaches_student(auth.uid(), student_id) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: classes Read classes; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read classes" ON public.classes FOR SELECT TO authenticated USING (true);
--
-- Name: curriculum_topics Read curriculum topics; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read curriculum topics" ON public.curriculum_topics FOR SELECT TO authenticated USING (true);
--
-- Name: homework Read homework for class; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read homework for class" ON public.homework FOR SELECT TO authenticated USING (((EXISTS ( SELECT 1
   FROM public.students s
  WHERE ((s.user_id = auth.uid()) AND (s.class_id = homework.class_id)))) OR (EXISTS ( SELECT 1
   FROM public.students s
  WHERE ((s.parent_id = auth.uid()) AND (s.class_id = homework.class_id)))) OR (teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: lessons Read lessons; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read lessons" ON public.lessons FOR SELECT TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role) OR (EXISTS ( SELECT 1
   FROM public.students s
  WHERE ((s.user_id = auth.uid()) AND (s.class_id = lessons.class_id)))) OR (EXISTS ( SELECT 1
   FROM public.students s
  WHERE ((s.parent_id = auth.uid()) AND (s.class_id = lessons.class_id))))));
--
-- Name: messages Read own messages; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read own messages" ON public.messages FOR SELECT TO authenticated USING (((sender_id = auth.uid()) OR (recipient_id = auth.uid())));
--
-- Name: user_roles Read own roles; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read own roles" ON public.user_roles FOR SELECT TO authenticated USING (((auth.uid() = user_id) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: remarks Read remarks; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read remarks" ON public.remarks FOR SELECT TO authenticated USING (((student_id = auth.uid()) OR public.is_parent_of(auth.uid(), student_id) OR (teacher_id = auth.uid()) OR public.teacher_teaches_student(auth.uid(), student_id) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: schedule Read schedule; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read schedule" ON public.schedule FOR SELECT TO authenticated USING (true);
--
-- Name: subjects Read subjects; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read subjects" ON public.subjects FOR SELECT TO authenticated USING (true);
--
-- Name: homework_submissions Read submissions; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read submissions" ON public.homework_submissions FOR SELECT TO authenticated USING (((student_id = auth.uid()) OR public.is_parent_of(auth.uid(), student_id) OR (EXISTS ( SELECT 1
   FROM public.homework h
  WHERE ((h.id = homework_submissions.homework_id) AND (h.teacher_id = auth.uid())))) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: teacher_subjects Read teacher subjects; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Read teacher subjects" ON public.teacher_subjects FOR SELECT TO authenticated USING (true);
--
-- Name: messages Send messages; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Send messages" ON public.messages FOR INSERT TO authenticated WITH CHECK ((sender_id = auth.uid()));
--
-- Name: grades Students read own grades; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Students read own grades" ON public.grades FOR SELECT TO authenticated USING (((student_id = auth.uid()) OR public.is_parent_of(auth.uid(), student_id) OR public.teacher_teaches_student(auth.uid(), student_id) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: students Students read own record; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Students read own record" ON public.students FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR (parent_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'teacher'::public.app_role)));
--
-- Name: homework_submissions Students update own submission; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Students update own submission" ON public.homework_submissions FOR UPDATE TO authenticated USING (((student_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM public.homework h
  WHERE ((h.id = homework_submissions.homework_id) AND (h.teacher_id = auth.uid())))) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: homework_submissions Students upsert own submission; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Students upsert own submission" ON public.homework_submissions FOR INSERT TO authenticated WITH CHECK ((student_id = auth.uid()));
--
-- Name: absences Teachers delete absences; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers delete absences" ON public.absences FOR DELETE TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: grades Teachers delete own grades; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers delete own grades" ON public.grades FOR DELETE TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: lessons Teachers delete own lessons; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers delete own lessons" ON public.lessons FOR DELETE TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: remarks Teachers delete own remarks; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers delete own remarks" ON public.remarks FOR DELETE TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: absences Teachers insert absences; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers insert absences" ON public.absences FOR INSERT TO authenticated WITH CHECK ((public.has_role(auth.uid(), 'teacher'::public.app_role) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: grades Teachers insert grades; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers insert grades" ON public.grades FOR INSERT TO authenticated WITH CHECK (((teacher_id = auth.uid()) AND (public.has_role(auth.uid(), 'teacher'::public.app_role) OR public.has_role(auth.uid(), 'admin'::public.app_role))));
--
-- Name: lessons Teachers insert own lessons; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers insert own lessons" ON public.lessons FOR INSERT TO authenticated WITH CHECK (((teacher_id = auth.uid()) AND (public.has_role(auth.uid(), 'teacher'::public.app_role) OR public.has_role(auth.uid(), 'admin'::public.app_role))));
--
-- Name: remarks Teachers insert remarks; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers insert remarks" ON public.remarks FOR INSERT TO authenticated WITH CHECK (((teacher_id = auth.uid()) AND (public.has_role(auth.uid(), 'teacher'::public.app_role) OR public.has_role(auth.uid(), 'admin'::public.app_role))));
--
-- Name: homework Teachers manage homework; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers manage homework" ON public.homework TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role))) WITH CHECK (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: absences Teachers update absences; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers update absences" ON public.absences FOR UPDATE TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role) OR (EXISTS ( SELECT 1
   FROM (public.students s
     JOIN public.classes c ON ((c.id = s.class_id)))
  WHERE ((s.user_id = absences.student_id) AND (c.homeroom_teacher_id = auth.uid()))))));
--
-- Name: grades Teachers update own grades; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers update own grades" ON public.grades FOR UPDATE TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: lessons Teachers update own lessons; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers update own lessons" ON public.lessons FOR UPDATE TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: remarks Teachers update own remarks; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Teachers update own remarks" ON public.remarks FOR UPDATE TO authenticated USING (((teacher_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'::public.app_role)));
--
-- Name: messages Update own received messages; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Update own received messages" ON public.messages FOR UPDATE TO authenticated USING ((recipient_id = auth.uid()));
--
-- Name: profiles Users update own profile; Type: POLICY; Schema: public; Owner: -
--
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING ((auth.uid() = id));
--
-- Name: absences; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.absences ENABLE ROW LEVEL SECURITY;
--
-- Name: classes; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
--
-- Name: curriculum_topics; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.curriculum_topics ENABLE ROW LEVEL SECURITY;
--
-- Name: grades; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY;
--
-- Name: holidays; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
--
-- Name: homework; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.homework ENABLE ROW LEVEL SECURITY;
--
-- Name: homework_submissions; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.homework_submissions ENABLE ROW LEVEL SECURITY;
--
-- Name: lessons; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
--
-- Name: messages; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
--
-- Name: remarks; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.remarks ENABLE ROW LEVEL SECURITY;
--
-- Name: schedule; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.schedule ENABLE ROW LEVEL SECURITY;
--
-- Name: students; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
--
-- Name: subjects; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
--
-- Name: teacher_subjects; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.teacher_subjects ENABLE ROW LEVEL SECURITY;
--
-- Name: terms; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.terms ENABLE ROW LEVEL SECURITY;
--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -
--
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
--
-- PostgreSQL database dump complete
--
\unrestrict CCIlufMXtqtmthHv8T6awAmejVAwzuyzCpd5JEqm0iRBoJJQb768b3ZsPy0edrp

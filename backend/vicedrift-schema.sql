--
-- PostgreSQL database dump
--

\restrict hbn42BxXhG5HfOhAssdco9DNudkAdJAQ1KeYobaUOeXsGw4YqVCfRQWD47OkMey

-- Dumped from database version 17.11 (Debian 17.11-1.pgdg12+2)
-- Dumped by pg_dump version 17.11 (Debian 17.11-1.pgdg12+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: vector; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;


--
-- Name: EXTENSION vector; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION vector IS 'vector data type and ivfflat and hnsw access methods';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: chat_conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_conversations (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    title text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    project_id bigint,
    summary text,
    summarized_through_message_id bigint
);


--
-- Name: chat_conversations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.chat_conversations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: chat_conversations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.chat_conversations_id_seq OWNED BY public.chat_conversations.id;


--
-- Name: chat_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_messages (
    id bigint NOT NULL,
    conversation_id bigint NOT NULL,
    role text NOT NULL,
    content text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chat_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])))
);


--
-- Name: chat_messages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.chat_messages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: chat_messages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.chat_messages_id_seq OWNED BY public.chat_messages.id;


--
-- Name: embeddings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.embeddings (
    id bigint NOT NULL,
    source_type character varying(50) NOT NULL,
    content text NOT NULL,
    embedding public.vector(1536) NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: embeddings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.embeddings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: embeddings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.embeddings_id_seq OWNED BY public.embeddings.id;


--
-- Name: ideas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ideas (
    id bigint NOT NULL,
    project_id bigint NOT NULL,
    research_id bigint,
    title text NOT NULL,
    description text NOT NULL,
    type text DEFAULT 'other'::text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id bigint NOT NULL,
    CONSTRAINT ideas_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'generated'::text, 'saved'::text, 'discarded'::text]))),
    CONSTRAINT ideas_type_check CHECK ((type = ANY (ARRAY['informative'::text, 'visual'::text, 'action'::text, 'ambient'::text, 'showcase'::text, 'reaction'::text, 'comparison'::text, 'other'::text])))
);


--
-- Name: ideas_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ideas_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ideas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ideas_id_seq OWNED BY public.ideas.id;


--
-- Name: ingestion_discovery_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ingestion_discovery_state (
    source_id text NOT NULL,
    last_started_at timestamp with time zone NOT NULL,
    next_allowed_at timestamp with time zone NOT NULL
);


--
-- Name: ingestion_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ingestion_items (
    id bigint NOT NULL,
    source character varying(100) NOT NULL,
    url text NOT NULL,
    title text NOT NULL,
    published_at timestamp with time zone,
    status character varying(20) NOT NULL,
    reason text,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone
);


--
-- Name: ingestion_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ingestion_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ingestion_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ingestion_items_id_seq OWNED BY public.ingestion_items.id;


--
-- Name: projects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.projects (
    id bigint NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id bigint NOT NULL
);


--
-- Name: projects_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.projects_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: projects_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.projects_id_seq OWNED BY public.projects.id;


--
-- Name: research; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.research (
    id bigint NOT NULL,
    project_id bigint NOT NULL,
    query text NOT NULL,
    result text,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id bigint NOT NULL,
    CONSTRAINT research_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text])))
);


--
-- Name: research_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.research_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: research_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.research_id_seq OWNED BY public.research.id;


--
-- Name: saved_montages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_montages (
    id integer NOT NULL,
    user_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    timeline_items jsonb NOT NULL,
    orchestration_summary text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    project_id bigint
);


--
-- Name: saved_montages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.saved_montages_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: saved_montages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.saved_montages_id_seq OWNED BY public.saved_montages.id;


--
-- Name: screenplays; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.screenplays (
    id bigint NOT NULL,
    project_id bigint NOT NULL,
    idea_id bigint,
    title text NOT NULL,
    content text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id bigint NOT NULL,
    CONSTRAINT screenplays_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'generated'::text, 'saved'::text, 'discarded'::text])))
);


--
-- Name: screenplays_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.screenplays_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: screenplays_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.screenplays_id_seq OWNED BY public.screenplays.id;


--
-- Name: semantic_cache; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.semantic_cache (
    id integer NOT NULL,
    prompt text NOT NULL,
    embedding public.vector(1536) NOT NULL,
    response text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    user_id bigint,
    project_id bigint,
    task_type text,
    context_hash text,
    model_name text
);


--
-- Name: semantic_cache_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.semantic_cache_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: semantic_cache_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.semantic_cache_id_seq OWNED BY public.semantic_cache.id;


--
-- Name: user_ai_usage_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_ai_usage_events (
    id uuid NOT NULL,
    user_id bigint NOT NULL,
    period_start date NOT NULL,
    operation_type text NOT NULL,
    status text NOT NULL,
    reserved_cost_usd numeric(14,8) NOT NULL,
    actual_cost_usd numeric(14,8),
    model_name text,
    input_tokens integer,
    output_tokens integer,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    settled_at timestamp with time zone,
    released_at timestamp with time zone,
    CONSTRAINT user_ai_usage_events_actual_cost_usd_check CHECK (((actual_cost_usd IS NULL) OR (actual_cost_usd >= (0)::numeric))),
    CONSTRAINT user_ai_usage_events_input_tokens_check CHECK (((input_tokens IS NULL) OR (input_tokens >= 0))),
    CONSTRAINT user_ai_usage_events_output_tokens_check CHECK (((output_tokens IS NULL) OR (output_tokens >= 0))),
    CONSTRAINT user_ai_usage_events_reserved_cost_usd_check CHECK ((reserved_cost_usd >= (0)::numeric)),
    CONSTRAINT user_ai_usage_events_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'settled'::text, 'released'::text])))
);


--
-- Name: user_ai_usage_monthly; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_ai_usage_monthly (
    user_id bigint NOT NULL,
    period_start date NOT NULL,
    request_count integer DEFAULT 0 NOT NULL,
    actual_cost_usd numeric(14,8) DEFAULT 0 NOT NULL,
    reserved_cost_usd numeric(14,8) DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    budget_usd numeric(14,8) DEFAULT 0 NOT NULL,
    CONSTRAINT user_ai_usage_monthly_actual_cost_usd_check CHECK ((actual_cost_usd >= (0)::numeric)),
    CONSTRAINT user_ai_usage_monthly_request_count_check CHECK ((request_count >= 0)),
    CONSTRAINT user_ai_usage_monthly_reserved_cost_usd_check CHECK ((reserved_cost_usd >= (0)::numeric))
);


--
-- Name: user_assets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_assets (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    file_name character varying(255) NOT NULL,
    storage_path text NOT NULL,
    file_type character varying(50) NOT NULL,
    duration_seconds numeric(6,2) DEFAULT 0.00,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    project_id bigint
);


--
-- Name: user_assets_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_assets_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_assets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_assets_id_seq OWNED BY public.user_assets.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    email character varying(255) NOT NULL,
    password_hash text NOT NULL,
    name character varying(120),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    plan_type character varying(50) DEFAULT 'free'::character varying NOT NULL,
    monthly_requests_count integer DEFAULT 0 NOT NULL,
    last_reset_date timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: video_chunks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.video_chunks (
    id bigint NOT NULL,
    asset_id bigint NOT NULL,
    user_id bigint NOT NULL,
    chunk_index integer NOT NULL,
    start_time numeric(6,2) NOT NULL,
    end_time numeric(6,2) NOT NULL,
    duration_seconds numeric(5,2) NOT NULL,
    theme_tags text[],
    embedding public.vector(1536),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    project_id bigint
);


--
-- Name: video_chunks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.video_chunks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: video_chunks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.video_chunks_id_seq OWNED BY public.video_chunks.id;


--
-- Name: chat_conversations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations ALTER COLUMN id SET DEFAULT nextval('public.chat_conversations_id_seq'::regclass);


--
-- Name: chat_messages id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages ALTER COLUMN id SET DEFAULT nextval('public.chat_messages_id_seq'::regclass);


--
-- Name: embeddings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.embeddings ALTER COLUMN id SET DEFAULT nextval('public.embeddings_id_seq'::regclass);


--
-- Name: ideas id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ideas ALTER COLUMN id SET DEFAULT nextval('public.ideas_id_seq'::regclass);


--
-- Name: ingestion_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ingestion_items ALTER COLUMN id SET DEFAULT nextval('public.ingestion_items_id_seq'::regclass);


--
-- Name: projects id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects ALTER COLUMN id SET DEFAULT nextval('public.projects_id_seq'::regclass);


--
-- Name: research id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.research ALTER COLUMN id SET DEFAULT nextval('public.research_id_seq'::regclass);


--
-- Name: saved_montages id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_montages ALTER COLUMN id SET DEFAULT nextval('public.saved_montages_id_seq'::regclass);


--
-- Name: screenplays id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.screenplays ALTER COLUMN id SET DEFAULT nextval('public.screenplays_id_seq'::regclass);


--
-- Name: semantic_cache id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semantic_cache ALTER COLUMN id SET DEFAULT nextval('public.semantic_cache_id_seq'::regclass);


--
-- Name: user_assets id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_assets ALTER COLUMN id SET DEFAULT nextval('public.user_assets_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: video_chunks id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_chunks ALTER COLUMN id SET DEFAULT nextval('public.video_chunks_id_seq'::regclass);


--
-- Name: chat_conversations chat_conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_pkey PRIMARY KEY (id);


--
-- Name: chat_messages chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_pkey PRIMARY KEY (id);


--
-- Name: embeddings embeddings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.embeddings
    ADD CONSTRAINT embeddings_pkey PRIMARY KEY (id);


--
-- Name: ideas ideas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ideas
    ADD CONSTRAINT ideas_pkey PRIMARY KEY (id);


--
-- Name: ingestion_discovery_state ingestion_discovery_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ingestion_discovery_state
    ADD CONSTRAINT ingestion_discovery_state_pkey PRIMARY KEY (source_id);


--
-- Name: ingestion_items ingestion_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ingestion_items
    ADD CONSTRAINT ingestion_items_pkey PRIMARY KEY (id);


--
-- Name: ingestion_items ingestion_items_url_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ingestion_items
    ADD CONSTRAINT ingestion_items_url_key UNIQUE (url);


--
-- Name: projects projects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (id);


--
-- Name: research research_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.research
    ADD CONSTRAINT research_pkey PRIMARY KEY (id);


--
-- Name: saved_montages saved_montages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_montages
    ADD CONSTRAINT saved_montages_pkey PRIMARY KEY (id);


--
-- Name: screenplays screenplays_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.screenplays
    ADD CONSTRAINT screenplays_pkey PRIMARY KEY (id);


--
-- Name: semantic_cache semantic_cache_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semantic_cache
    ADD CONSTRAINT semantic_cache_pkey PRIMARY KEY (id);


--
-- Name: user_ai_usage_events user_ai_usage_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_ai_usage_events
    ADD CONSTRAINT user_ai_usage_events_pkey PRIMARY KEY (id);


--
-- Name: user_ai_usage_monthly user_ai_usage_monthly_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_ai_usage_monthly
    ADD CONSTRAINT user_ai_usage_monthly_pkey PRIMARY KEY (user_id, period_start);


--
-- Name: user_assets user_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_assets
    ADD CONSTRAINT user_assets_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: video_chunks video_chunks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_chunks
    ADD CONSTRAINT video_chunks_pkey PRIMARY KEY (id);


--
-- Name: embeddings_embedding_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX embeddings_embedding_idx ON public.embeddings USING hnsw (embedding public.vector_cosine_ops);


--
-- Name: idx_chat_conversations_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_conversations_user_id ON public.chat_conversations USING btree (user_id);


--
-- Name: idx_chat_conversations_user_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_conversations_user_project ON public.chat_conversations USING btree (user_id, project_id, updated_at DESC);


--
-- Name: idx_chat_conversations_user_updated_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_conversations_user_updated_at ON public.chat_conversations USING btree (user_id, updated_at DESC);


--
-- Name: idx_chat_messages_conversation_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_messages_conversation_created_at ON public.chat_messages USING btree (conversation_id, created_at);


--
-- Name: idx_chat_messages_conversation_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_chat_messages_conversation_id ON public.chat_messages USING btree (conversation_id);


--
-- Name: idx_ideas_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ideas_user_id ON public.ideas USING btree (user_id);


--
-- Name: idx_projects_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_projects_user_id ON public.projects USING btree (user_id);


--
-- Name: idx_research_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_research_user_id ON public.research USING btree (user_id);


--
-- Name: idx_screenplays_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_screenplays_user_id ON public.screenplays USING btree (user_id);


--
-- Name: idx_user_ai_usage_events_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_ai_usage_events_pending ON public.user_ai_usage_events USING btree (user_id, period_start, status) WHERE (status = 'pending'::text);


--
-- Name: idx_user_ai_usage_events_user_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_ai_usage_events_user_period ON public.user_ai_usage_events USING btree (user_id, period_start);


--
-- Name: idx_user_assets_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_assets_user_id ON public.user_assets USING btree (user_id);


--
-- Name: idx_video_chunks_tags; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_video_chunks_tags ON public.video_chunks USING gin (theme_tags);


--
-- Name: idx_video_chunks_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_video_chunks_user_id ON public.video_chunks USING btree (user_id);


--
-- Name: semantic_cache_embedding_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX semantic_cache_embedding_idx ON public.semantic_cache USING hnsw (embedding public.vector_cosine_ops);


--
-- Name: semantic_cache_scope_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX semantic_cache_scope_idx ON public.semantic_cache USING btree (user_id, task_type, context_hash, project_id) WHERE ((user_id IS NOT NULL) AND (context_hash IS NOT NULL));


--
-- Name: chat_conversations chat_conversations_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;


--
-- Name: chat_conversations chat_conversations_summarized_through_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_summarized_through_message_id_fkey FOREIGN KEY (summarized_through_message_id) REFERENCES public.chat_messages(id) ON DELETE SET NULL;


--
-- Name: chat_conversations chat_conversations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: chat_messages chat_messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.chat_conversations(id) ON DELETE CASCADE;


--
-- Name: ideas ideas_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ideas
    ADD CONSTRAINT ideas_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: ideas ideas_research_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ideas
    ADD CONSTRAINT ideas_research_id_fkey FOREIGN KEY (research_id) REFERENCES public.research(id) ON DELETE SET NULL;


--
-- Name: ideas ideas_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ideas
    ADD CONSTRAINT ideas_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: projects projects_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: research research_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.research
    ADD CONSTRAINT research_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: research research_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.research
    ADD CONSTRAINT research_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: saved_montages saved_montages_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_montages
    ADD CONSTRAINT saved_montages_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: saved_montages saved_montages_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_montages
    ADD CONSTRAINT saved_montages_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: screenplays screenplays_idea_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.screenplays
    ADD CONSTRAINT screenplays_idea_id_fkey FOREIGN KEY (idea_id) REFERENCES public.ideas(id) ON DELETE SET NULL;


--
-- Name: screenplays screenplays_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.screenplays
    ADD CONSTRAINT screenplays_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: screenplays screenplays_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.screenplays
    ADD CONSTRAINT screenplays_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: semantic_cache semantic_cache_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semantic_cache
    ADD CONSTRAINT semantic_cache_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: semantic_cache semantic_cache_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semantic_cache
    ADD CONSTRAINT semantic_cache_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_ai_usage_events user_ai_usage_events_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_ai_usage_events
    ADD CONSTRAINT user_ai_usage_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_ai_usage_monthly user_ai_usage_monthly_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_ai_usage_monthly
    ADD CONSTRAINT user_ai_usage_monthly_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_assets user_assets_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_assets
    ADD CONSTRAINT user_assets_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: user_assets user_assets_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_assets
    ADD CONSTRAINT user_assets_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: video_chunks video_chunks_asset_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_chunks
    ADD CONSTRAINT video_chunks_asset_id_fkey FOREIGN KEY (asset_id) REFERENCES public.user_assets(id) ON DELETE CASCADE;


--
-- Name: video_chunks video_chunks_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_chunks
    ADD CONSTRAINT video_chunks_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: video_chunks video_chunks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.video_chunks
    ADD CONSTRAINT video_chunks_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict hbn42BxXhG5HfOhAssdco9DNudkAdJAQ1KeYobaUOeXsGw4YqVCfRQWD47OkMey


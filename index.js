/**
 * TaskFlow — Modern To-Do List & Productivity Dashboard
 * Upgraded from existing index.js with ES6+ architecture,
 * structured localStorage persistence, safe legacy migration,
 * categories, priorities, search/filter/sort, stats, themes,
 * confirmation dialogs, celebrations, and keyboard shortcuts.
 */
(() => {
    'use strict';

    /* ======================================================================
       Constants & Configuration
       ====================================================================== */

    const STORAGE_KEYS = {
        TASKS: 'taskflow_tasks_v1',
        CATEGORIES: 'taskflow_categories_v1',
        THEME: 'taskflow_theme_v1',
        INITIALIZED: 'taskflow_initialized_v1',
        LEGACY_DATA: 'data',
    };

    const VALID_PRIORITIES = ['low', 'medium', 'high'];
    const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };
    const PRIORITY_LABEL = { high: 'High', medium: 'Medium', low: 'Low' };

    const VIEW_TITLES = {
        all: 'All Tasks',
        today: 'Today',
        upcoming: 'Upcoming',
        pending: 'Pending',
        overdue: 'Overdue',
        completed: 'Completed',
    };

    const CATEGORY_COLORS = [
        '#3454D1',
        '#0D9488',
        '#7C3AED',
        '#EA580C',
        '#DB2777',
        '#16A34A',
        '#D97706',
        '#0284C7',
        '#64748B',
    ];

    const DEFAULT_CATEGORIES = [
        { id: 'personal', name: 'Personal', color: '#3454D1', builtin: true },
        { id: 'work', name: 'Work', color: '#7C3AED', builtin: true },
        { id: 'education', name: 'Education', color: '#0284C7', builtin: true },
        { id: 'shopping', name: 'Shopping', color: '#EA580C', builtin: true },
        { id: 'health', name: 'Health', color: '#16A34A', builtin: true },
        { id: 'other', name: 'Other', color: '#64748B', builtin: true },
    ];

    /* ======================================================================
       Utility Helpers (Dates, Storage, Validation, IDs)
       ====================================================================== */

    const generateId = (prefix = 'id') => {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return `${prefix}_${crypto.randomUUID()}`;
        }
        return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    };

    const pad2 = (n) => String(n).padStart(2, '0');

    const getLocalDateString = (date = new Date()) => {
        return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    };

    const addDaysToToday = (days) => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() + days);
        return getLocalDateString(d);
    };

    const isValidDateString = (value) => {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const [y, m, d] = value.split('-').map(Number);
        const parsed = new Date(y, m - 1, d);
        return (
            parsed.getFullYear() === y &&
            parsed.getMonth() === m - 1 &&
            parsed.getDate() === d
        );
    };

    const formatDueDate = (dateStr) => {
        if (!isValidDateString(dateStr)) return null;
        const today = getLocalDateString();
        const tomorrow = addDaysToToday(1);
        const yesterday = addDaysToToday(-1);
        const [y, m, d] = dateStr.split('-').map(Number);
        const target = new Date(y, m - 1, d);
        const nowYear = new Date().getFullYear();

        if (dateStr === today) return 'Today';
        if (dateStr === tomorrow) return 'Tomorrow';
        if (dateStr === yesterday) return 'Yesterday';

        const options = { month: 'short', day: 'numeric' };
        if (y !== nowYear) options.year = 'numeric';
        return target.toLocaleDateString(undefined, options);
    };

    const formatDateTimeShort = (isoStr) => {
        if (!isoStr) return '';
        const date = new Date(isoStr);
        if (Number.isNaN(date.getTime())) return '';
        return date.toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    const formatRelativeCreated = (isoStr) => {
        if (!isoStr) return '';
        const date = new Date(isoStr);
        if (Number.isNaN(date.getTime())) return '';
        const today = getLocalDateString();
        const createdDay = getLocalDateString(date);
        if (createdDay === today) return 'Added today';
        if (createdDay === addDaysToToday(-1)) return 'Added yesterday';
        return `Added ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
    };

    const isTaskOverdue = (task) => {
        return !task.completed && isValidDateString(task.dueDate) && task.dueDate < getLocalDateString();
    };

    const isTaskDueToday = (task) => {
        return !task.completed && task.dueDate === getLocalDateString();
    };

    const isTaskUpcoming = (task) => {
        return !task.completed && isValidDateString(task.dueDate) && task.dueDate > getLocalDateString();
    };

    const createSvg = (pathMarkup, { width = 16, height = 16, strokeWidth = 2, className = '' } = {}) => {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('width', String(width));
        svg.setAttribute('height', String(height));
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', String(strokeWidth));
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        if (className) svg.setAttribute('class', className);
        svg.innerHTML = pathMarkup;
        return svg;
    };

    const ICONS = {
        check: '<polyline points="20 6 9 17 4 12"></polyline>',
        edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>',
        trash: '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>',
        calendar: '<rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>',
        alert: '<circle cx="12" cy="12" r="9"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>',
        emptyInbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>',
        emptySearch: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
        emptyCelebrate: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>',
        clock: '<circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 14"></polyline>',
    };

    const storage = {
        get(key) {
            try {
                return window.localStorage.getItem(key);
            } catch (err) {
                console.warn(`Storage read failed for "${key}":`, err);
                return null;
            }
        },
        set(key, value) {
            try {
                window.localStorage.setItem(key, value);
                return true;
            } catch (err) {
                console.warn(`Storage write failed for "${key}":`, err);
                showToast('Unable to save changes to browser storage.', 'error');
                return false;
            }
        },
        getJSON(key, fallback = null) {
            const raw = this.get(key);
            if (!raw) return fallback;
            try {
                return JSON.parse(raw);
            } catch (err) {
                console.warn(`Invalid JSON in storage key "${key}":`, err);
                return fallback;
            }
        },
        setJSON(key, value) {
            try {
                return this.set(key, JSON.stringify(value));
            } catch (err) {
                console.warn(`Failed to serialize key "${key}":`, err);
                return false;
            }
        },
    };

    /* ======================================================================
       Data Normalization & Legacy Migration
       ====================================================================== */

    const sanitizeCategory = (raw) => {
        if (!raw || typeof raw !== 'object') return null;
        const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 24) : '';
        const id = typeof raw.id === 'string' ? raw.id.trim() : '';
        if (!name || !id) return null;
        const color = typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
            ? raw.color
            : CATEGORY_COLORS[0];
        return {
            id,
            name,
            color,
            builtin: Boolean(raw.builtin),
        };
    };

    const sanitizeTask = (raw, validCategoryIds) => {
        if (!raw || typeof raw !== 'object') return null;
        const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 140) : '';
        if (!title) return null;

        const nowIso = new Date().toISOString();
        const priority = VALID_PRIORITIES.includes(raw.priority) ? raw.priority : 'medium';
        const category = validCategoryIds.has(raw.category) ? raw.category : 'other';
        const dueDate = isValidDateString(raw.dueDate) ? raw.dueDate : '';
        const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 500) : '';
        const createdAt = raw.createdAt && !Number.isNaN(new Date(raw.createdAt).getTime())
            ? raw.createdAt
            : nowIso;
        const updatedAt = raw.updatedAt && !Number.isNaN(new Date(raw.updatedAt).getTime())
            ? raw.updatedAt
            : createdAt;
        const completed = Boolean(raw.completed);
        const completedAt = completed && raw.completedAt && !Number.isNaN(new Date(raw.completedAt).getTime())
            ? raw.completedAt
            : (completed ? nowIso : null);

        return {
            id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('task'),
            title,
            description,
            priority,
            category,
            dueDate,
            completed,
            createdAt,
            updatedAt,
            completedAt,
        };
    };

    /**
     * Safely migrates legacy tasks saved under localStorage key "data" (raw <li> HTML).
     * Uses DOMParser so no scripts are ever executed.
     */
    const migrateLegacyTasks = () => {
        const legacyHtml = storage.get(STORAGE_KEYS.LEGACY_DATA);
        if (!legacyHtml || typeof legacyHtml !== 'string' || !legacyHtml.trim()) {
            return [];
        }

        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(`<ul>${legacyHtml}</ul>`, 'text/html');
            const items = Array.from(doc.querySelectorAll('li'));
            const nowIso = new Date().toISOString();

            return items
                .map((li) => {
                    // Remove trailing delete <span> (×) before reading text
                    li.querySelectorAll('span').forEach((s) => s.remove());
                    const title = (li.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140);
                    if (!title) return null;
                    const completed = li.classList.contains('checked');
                    return {
                        id: generateId('task'),
                        title,
                        description: '',
                        priority: 'medium',
                        category: 'personal',
                        dueDate: '',
                        completed,
                        createdAt: nowIso,
                        updatedAt: nowIso,
                        completedAt: completed ? nowIso : null,
                    };
                })
                .filter(Boolean);
        } catch (err) {
            console.warn('Legacy task migration failed:', err);
            return [];
        }
    };

    const createStarterTasks = () => {
        const now = Date.now();
        return [
            {
                id: generateId('task'),
                title: 'Review project roadmap & priorities',
                description: 'Go through Q1 milestones and flag any blockers before the team check-in.',
                priority: 'high',
                category: 'work',
                dueDate: getLocalDateString(),
                completed: false,
                createdAt: new Date(now - 3600 * 1000 * 5).toISOString(),
                updatedAt: new Date(now - 3600 * 1000 * 5).toISOString(),
                completedAt: null,
            },
            {
                id: generateId('task'),
                title: 'Pick up groceries for the week',
                description: 'Fresh vegetables, coffee beans, oats, and olive oil.',
                priority: 'medium',
                category: 'shopping',
                dueDate: addDaysToToday(1),
                completed: false,
                createdAt: new Date(now - 3600 * 1000 * 12).toISOString(),
                updatedAt: new Date(now - 3600 * 1000 * 12).toISOString(),
                completedAt: null,
            },
            {
                id: generateId('task'),
                title: 'Submit JavaScript module assignment',
                description: 'Double-check responsive layout and localStorage validation.',
                priority: 'high',
                category: 'education',
                dueDate: addDaysToToday(-1),
                completed: false,
                createdAt: new Date(now - 3600 * 1000 * 30).toISOString(),
                updatedAt: new Date(now - 3600 * 1000 * 30).toISOString(),
                completedAt: null,
            },
            {
                id: generateId('task'),
                title: 'Morning 30-minute walk',
                description: 'Quick outdoor reset before starting deep work.',
                priority: 'low',
                category: 'health',
                dueDate: getLocalDateString(),
                completed: true,
                createdAt: new Date(now - 3600 * 1000 * 8).toISOString(),
                updatedAt: new Date(now - 3600 * 1000 * 2).toISOString(),
                completedAt: new Date(now - 3600 * 1000 * 2).toISOString(),
            },
        ];
    };

    /* ======================================================================
       Application State
       ====================================================================== */

    const state = {
        tasks: [],
        categories: [],
        theme: 'light',
        view: 'all',               // all | today | upcoming | pending | overdue | completed
        selectedCategory: 'all',   // 'all' | category id
        priorityFilter: 'all',     // all | high | medium | low
        searchQuery: '',
        sortBy: 'newest',          // newest | oldest | due-asc | priority-desc | title-asc | title-desc
        selectedModalPriority: 'medium',
        selectedCategoryColor: CATEGORY_COLORS[0],
        overdueBannerDismissed: false,
        migratedLegacyCount: 0,
    };

    let confirmResolver = null;
    let lastFocusedElement = null;
    let activeConfettiRaf = null;
    let midnightTimer = null;

    /* ======================================================================
       DOM References
       ====================================================================== */

    const dom = {
        root: document.documentElement,
        confettiCanvas: document.getElementById('confettiCanvas'),
        toastContainer: document.getElementById('toastContainer'),

        // Sidebar & Header
        sidebar: document.getElementById('sidebar'),
        sidebarBackdrop: document.getElementById('sidebarBackdrop'),
        mobileMenuBtn: document.getElementById('mobileMenuBtn'),
        closeSidebarBtn: document.getElementById('closeSidebarBtn'),
        sidebarNewTaskBtn: document.getElementById('sidebarNewTaskBtn'),
        desktopNewTaskBtn: document.getElementById('desktopNewTaskBtn'),
        mobileNewTaskBtn: document.getElementById('mobileNewTaskBtn'),
        navViews: document.getElementById('navViews'),
        categoryList: document.getElementById('categoryList'),
        manageCategoriesBtn: document.getElementById('manageCategoriesBtn'),
        openAddCategoryBtn: document.getElementById('openAddCategoryBtn'),

        // Theme toggles & Shortcuts
        themeToggleSidebar: document.getElementById('themeToggleSidebar'),
        themeToggleDesktop: document.getElementById('themeToggleDesktop'),
        themeToggleMobile: document.getElementById('themeToggleMobile'),
        shortcutsBtn: document.getElementById('shortcutsBtn'),

        // View Count Badges
        countViewAll: document.getElementById('countViewAll'),
        countViewToday: document.getElementById('countViewToday'),
        countViewUpcoming: document.getElementById('countViewUpcoming'),
        countViewPending: document.getElementById('countViewPending'),
        countViewOverdue: document.getElementById('countViewOverdue'),
        countViewCompleted: document.getElementById('countViewCompleted'),

        // Greeting & Overdue Banner
        greetingText: document.getElementById('greetingText'),
        currentDateText: document.getElementById('currentDateText'),
        overdueBanner: document.getElementById('overdueBanner'),
        overdueBannerText: document.getElementById('overdueBannerText'),
        reviewOverdueBtn: document.getElementById('reviewOverdueBtn'),
        dismissOverdueBannerBtn: document.getElementById('dismissOverdueBannerBtn'),

        // Dashboard Stats
        statCardTotal: document.getElementById('statCardTotal'),
        statCardCompleted: document.getElementById('statCardCompleted'),
        statCardPending: document.getElementById('statCardPending'),
        statCardOverdue: document.getElementById('statCardOverdue'),
        statTotal: document.getElementById('statTotal'),
        statCompleted: document.getElementById('statCompleted'),
        statPending: document.getElementById('statPending'),
        statOverdue: document.getElementById('statOverdue'),
        progressPercent: document.getElementById('progressPercent'),
        progressSubtitle: document.getElementById('progressSubtitle'),
        progressBarTrack: document.getElementById('progressBarTrack'),
        progressBarFill: document.getElementById('progressBarFill'),
        priorityBreakdown: document.getElementById('priorityBreakdown'),

        // Quick Add
        quickAddForm: document.getElementById('quickAddForm'),
        quickAddInput: document.getElementById('quickAddInput'),
        quickAddPriority: document.getElementById('quickAddPriority'),
        quickAddCategory: document.getElementById('quickAddCategory'),
        quickAddDueDate: document.getElementById('quickAddDueDate'),
        quickAddExpandBtn: document.getElementById('quickAddExpandBtn'),
        quickAddError: document.getElementById('quickAddError'),

        // Search, Filter & Sort
        searchBox: document.querySelector('.search-box'),
        searchInput: document.getElementById('searchInput'),
        clearSearchBtn: document.getElementById('clearSearchBtn'),
        statusFilter: document.getElementById('statusFilter'),
        priorityFilter: document.getElementById('priorityFilter'),
        sortSelect: document.getElementById('sortSelect'),
        activeFiltersBar: document.getElementById('activeFiltersBar'),
        activeFilterChips: document.getElementById('activeFilterChips'),
        resetFiltersBtn: document.getElementById('resetFiltersBtn'),

        // List Section
        listSectionTitle: document.getElementById('listSectionTitle'),
        visibleTaskSummary: document.getElementById('visibleTaskSummary'),
        clearCompletedBtn: document.getElementById('clearCompletedBtn'),
        clearCompletedCount: document.getElementById('clearCompletedCount'),
        listContainer: document.getElementById('listContainer'),
        emptyState: document.getElementById('emptyState'),
        emptyStateIllustration: document.getElementById('emptyStateIllustration'),
        emptyStateTitle: document.getElementById('emptyStateTitle'),
        emptyStateSubtitle: document.getElementById('emptyStateSubtitle'),
        emptyStateActionBtn: document.getElementById('emptyStateActionBtn'),

        // Task Modal
        taskModal: document.getElementById('taskModal'),
        taskModalTitle: document.getElementById('taskModalTitle'),
        closeTaskModalBtn: document.getElementById('closeTaskModalBtn'),
        cancelTaskModalBtn: document.getElementById('cancelTaskModalBtn'),
        taskForm: document.getElementById('taskForm'),
        taskIdInput: document.getElementById('taskIdInput'),
        taskTitleInput: document.getElementById('taskTitleInput'),
        taskTitleError: document.getElementById('taskTitleError'),
        taskDescInput: document.getElementById('taskDescInput'),
        taskDescCount: document.getElementById('taskDescCount'),
        taskCategorySelect: document.getElementById('taskCategorySelect'),
        taskPriorityGroup: document.getElementById('taskPriorityGroup'),
        taskDueDateInput: document.getElementById('taskDueDateInput'),
        taskMetaRow: document.getElementById('taskMetaRow'),
        taskCreatedAtText: document.getElementById('taskCreatedAtText'),
        taskUpdatedAtText: document.getElementById('taskUpdatedAtText'),
        saveTaskBtn: document.getElementById('saveTaskBtn'),

        // Categories Modal
        categoriesModal: document.getElementById('categoriesModal'),
        closeCategoriesModalBtn: document.getElementById('closeCategoriesModalBtn'),
        doneCategoriesModalBtn: document.getElementById('doneCategoriesModalBtn'),
        addCategoryForm: document.getElementById('addCategoryForm'),
        newCategoryNameInput: document.getElementById('newCategoryNameInput'),
        newCategoryError: document.getElementById('newCategoryError'),
        colorSwatchPicker: document.getElementById('colorSwatchPicker'),
        categoryManagerList: document.getElementById('categoryManagerList'),

        // Confirm Modal
        confirmModal: document.getElementById('confirmModal'),
        confirmModalTitle: document.getElementById('confirmModalTitle'),
        confirmModalMessage: document.getElementById('confirmModalMessage'),
        confirmCancelBtn: document.getElementById('confirmCancelBtn'),
        confirmOkBtn: document.getElementById('confirmOkBtn'),
        closeConfirmModalBtn: document.getElementById('closeConfirmModalBtn'),

        // Shortcuts Modal
        shortcutsModal: document.getElementById('shortcutsModal'),
        closeShortcutsBtn: document.getElementById('closeShortcutsBtn'),
    };

    /* ======================================================================
       Persistence & Initialization
       ====================================================================== */

    const saveTasks = () => {
        storage.setJSON(STORAGE_KEYS.TASKS, state.tasks);
    };

    const saveCategories = () => {
        storage.setJSON(STORAGE_KEYS.CATEGORIES, state.categories);
    };

    const loadTheme = () => {
        const saved = storage.get(STORAGE_KEYS.THEME);
        if (saved === 'dark' || saved === 'light') {
            state.theme = saved;
        } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            state.theme = 'dark';
        } else {
            state.theme = 'light';
        }
        applyTheme(state.theme, false);
    };

    const applyTheme = (theme, persist = true) => {
        state.theme = theme === 'dark' ? 'dark' : 'light';
        dom.root.setAttribute('data-theme', state.theme);
        if (persist) {
            storage.set(STORAGE_KEYS.THEME, state.theme);
        }
    };

    const toggleTheme = () => {
        const next = state.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next, true);
        showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode`, 'info', { duration: 1800 });
    };

    const loadData = () => {
        // 1. Load & validate categories (always ensure built-in defaults exist)
        const storedCategories = storage.getJSON(STORAGE_KEYS.CATEGORIES, null);
        if (Array.isArray(storedCategories) && storedCategories.length > 0) {
            const seen = new Set();
            const valid = [];
            storedCategories.forEach((raw) => {
                const cat = sanitizeCategory(raw);
                if (cat && !seen.has(cat.id)) {
                    seen.add(cat.id);
                    valid.push(cat);
                }
            });
            // Ensure 'other' fallback category always exists
            if (!seen.has('other')) {
                valid.push({ ...DEFAULT_CATEGORIES.find((c) => c.id === 'other') });
            }
            state.categories = valid;
        } else {
            state.categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
            saveCategories();
        }

        const validCatIds = new Set(state.categories.map((c) => c.id));

        // 2. Load tasks, migrating legacy data if upgrading for the first time
        const storedTasks = storage.getJSON(STORAGE_KEYS.TASKS, null);
        const alreadyInitialized = storage.get(STORAGE_KEYS.INITIALIZED) === 'true';

        if (Array.isArray(storedTasks)) {
            state.tasks = storedTasks.map((t) => sanitizeTask(t, validCatIds)).filter(Boolean);
        } else if (!alreadyInitialized) {
            const migrated = migrateLegacyTasks();
            if (migrated.length > 0) {
                state.tasks = migrated.map((t) => sanitizeTask(t, validCatIds)).filter(Boolean);
                state.migratedLegacyCount = state.tasks.length;
            } else {
                state.tasks = createStarterTasks();
            }
            saveTasks();
            storage.set(STORAGE_KEYS.INITIALIZED, 'true');
        } else {
            state.tasks = [];
        }
    };

    /* ======================================================================
       Greeting & Date Header
       ====================================================================== */

    const updateGreeting = () => {
        const now = new Date();
        const hour = now.getHours();
        let greeting = 'Good evening';
        if (hour < 12) greeting = 'Good morning';
        else if (hour < 18) greeting = 'Good afternoon';

        dom.greetingText.textContent = greeting;
        dom.currentDateText.textContent = now.toLocaleDateString(undefined, {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    };

    const scheduleMidnightRefresh = () => {
        if (midnightTimer) window.clearTimeout(midnightTimer);
        const now = new Date();
        const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
        const msUntil = nextMidnight.getTime() - now.getTime();
        midnightTimer = window.setTimeout(() => {
            updateGreeting();
            renderAll();
            scheduleMidnightRefresh();
        }, msUntil);
    };

    /* ======================================================================
       Toast Notifications
       ====================================================================== */

    const showToast = (message, type = 'info', { duration = 3000, actionLabel = null, onAction = null } = {}) => {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.setAttribute('role', 'status');

        const content = document.createElement('div');
        content.className = 'toast-content';

        const dot = document.createElement('span');
        dot.className = 'toast-dot';
        dot.setAttribute('aria-hidden', 'true');

        const text = document.createElement('span');
        text.textContent = message;

        content.appendChild(dot);
        content.appendChild(text);
        toast.appendChild(content);

        let dismissTimer = null;
        const dismiss = () => {
            if (dismissTimer) window.clearTimeout(dismissTimer);
            toast.classList.add('is-leaving');
            window.setTimeout(() => toast.remove(), 190);
        };

        if (actionLabel && typeof onAction === 'function') {
            const actionBtn = document.createElement('button');
            actionBtn.type = 'button';
            actionBtn.className = 'toast-action';
            actionBtn.textContent = actionLabel;
            actionBtn.addEventListener('click', () => {
                onAction();
                dismiss();
            });
            toast.appendChild(actionBtn);
        }

        dom.toastContainer.appendChild(toast);

        // Keep max 4 visible toasts
        while (dom.toastContainer.children.length > 4) {
            dom.toastContainer.firstElementChild.remove();
        }

        dismissTimer = window.setTimeout(dismiss, duration);
    };

    /* ======================================================================
       Completion Celebration (Lightweight Canvas Confetti)
       ====================================================================== */

    const launchConfetti = (originEl = null, intensity = 'normal') => {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }
        const canvas = dom.confettiCanvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = window.innerWidth;
        const height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        let originX = width * 0.5;
        let originY = height * 0.35;
        if (originEl && typeof originEl.getBoundingClientRect === 'function') {
            const rect = originEl.getBoundingClientRect();
            originX = rect.left + rect.width / 2;
            originY = rect.top + rect.height / 2;
        }

        const palette = ['#3454D1', '#0D9488', '#F05545', '#FBBF24', '#7C3AED', '#34D399'];
        const count = intensity === 'grand' ? 75 : 26;
        const particles = Array.from({ length: count }, () => {
            const angle = Math.random() * Math.PI * 2;
            const speed = (intensity === 'grand' ? 4 : 2.6) + Math.random() * (intensity === 'grand' ? 7.5 : 4.6);
            return {
                x: originX,
                y: originY,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - (intensity === 'grand' ? 4.5 : 2.8),
                size: 4 + Math.random() * 5,
                color: palette[Math.floor(Math.random() * palette.length)],
                rotation: Math.random() * 360,
                vr: (Math.random() - 0.5) * 14,
                alpha: 1,
                decay: 0.014 + Math.random() * 0.012,
                shape: Math.random() > 0.4 ? 'rect' : 'circle',
            };
        });

        if (activeConfettiRaf) {
            window.cancelAnimationFrame(activeConfettiRaf);
        }

        const step = () => {
            ctx.clearRect(0, 0, width, height);
            let alive = 0;

            for (const p of particles) {
                if (p.alpha <= 0.02) continue;
                alive++;
                p.vy += 0.22; // gravity
                p.vx *= 0.985;
                p.x += p.vx;
                p.y += p.vy;
                p.rotation += p.vr;
                p.alpha -= p.decay;

                ctx.save();
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.translate(p.x, p.y);
                ctx.rotate((p.rotation * Math.PI) / 180);
                ctx.fillStyle = p.color;
                if (p.shape === 'rect') {
                    ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
                } else {
                    ctx.beginPath();
                    ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            if (alive > 0) {
                activeConfettiRaf = window.requestAnimationFrame(step);
            } else {
                ctx.clearRect(0, 0, width, height);
                activeConfettiRaf = null;
            }
        };

        activeConfettiRaf = window.requestAnimationFrame(step);
    };

    /* ======================================================================
       Modal Management & Confirmation Dialog
       ====================================================================== */

    const getAnyOpenModal = () => {
        const modals = [dom.confirmModal, dom.taskModal, dom.categoriesModal, dom.shortcutsModal];
        return modals.find((m) => !m.hidden) || null;
    };

    const openModal = (modalEl, focusEl = null) => {
        if (!getAnyOpenModal()) {
            lastFocusedElement = document.activeElement;
        }
        modalEl.hidden = false;
        document.body.style.overflow = 'hidden';
        window.requestAnimationFrame(() => {
            if (focusEl && typeof focusEl.focus === 'function') {
                focusEl.focus();
            }
        });
    };

    const closeModal = (modalEl) => {
        modalEl.hidden = true;
        if (!getAnyOpenModal()) {
            document.body.style.overflow = '';
            if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
                lastFocusedElement.focus();
                lastFocusedElement = null;
            }
        }
    };

    const showConfirmDialog = ({ title, message, confirmLabel = 'Delete', cancelLabel = 'Cancel' }) => {
        return new Promise((resolve) => {
            confirmResolver = resolve;
            dom.confirmModalTitle.textContent = title;
            dom.confirmModalMessage.textContent = message;
            dom.confirmOkBtn.textContent = confirmLabel;
            dom.confirmCancelBtn.textContent = cancelLabel;
            openModal(dom.confirmModal, dom.confirmCancelBtn);
        });
    };

    const resolveConfirmDialog = (accepted) => {
        closeModal(dom.confirmModal);
        if (confirmResolver) {
            const fn = confirmResolver;
            confirmResolver = null;
            fn(Boolean(accepted));
        }
    };

    /* ======================================================================
       Mobile Sidebar Drawer
       ====================================================================== */

    const openSidebar = () => {
        dom.sidebar.classList.add('open');
        dom.sidebarBackdrop.classList.add('open');
        dom.mobileMenuBtn.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
    };

    const closeSidebar = () => {
        dom.sidebar.classList.remove('open');
        dom.sidebarBackdrop.classList.remove('open');
        dom.mobileMenuBtn.setAttribute('aria-expanded', 'false');
        if (!getAnyOpenModal()) {
            document.body.style.overflow = '';
        }
    };

    /* ======================================================================
       Category Helpers & Management
       ====================================================================== */

    const getCategoryById = (id) => {
        return state.categories.find((c) => c.id === id)
            || state.categories.find((c) => c.id === 'other')
            || DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1];
    };

    const populateCategorySelects = () => {
        const selects = [dom.quickAddCategory, dom.taskCategorySelect];
        selects.forEach((select) => {
            const prevValue = select.value;
            select.innerHTML = '';
            state.categories.forEach((cat) => {
                const opt = document.createElement('option');
                opt.value = cat.id;
                opt.textContent = cat.name;
                select.appendChild(opt);
            });
            if (prevValue && state.categories.some((c) => c.id === prevValue)) {
                select.value = prevValue;
            } else if (state.categories.some((c) => c.id === 'personal')) {
                select.value = 'personal';
            }
        });
    };

    const renderColorSwatches = () => {
        dom.colorSwatchPicker.innerHTML = '';
        CATEGORY_COLORS.forEach((color) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `color-swatch${state.selectedCategoryColor === color ? ' selected' : ''}`;
            btn.style.backgroundColor = color;
            btn.setAttribute('role', 'radio');
            btn.setAttribute('aria-checked', String(state.selectedCategoryColor === color));
            btn.setAttribute('aria-label', `Select color ${color}`);
            btn.addEventListener('click', () => {
                state.selectedCategoryColor = color;
                renderColorSwatches();
            });
            dom.colorSwatchPicker.appendChild(btn);
        });
    };

    const renderCategoryManager = () => {
        dom.categoryManagerList.innerHTML = '';
        state.categories.forEach((cat) => {
            const count = state.tasks.filter((t) => t.category === cat.id).length;

            const li = document.createElement('li');
            li.className = 'category-manager-item';

            const info = document.createElement('div');
            info.className = 'category-manager-info';

            const dot = document.createElement('span');
            dot.className = 'category-dot';
            dot.style.backgroundColor = cat.color;

            const name = document.createElement('span');
            name.className = 'category-manager-name';
            name.textContent = cat.name;

            info.appendChild(dot);
            info.appendChild(name);

            if (cat.builtin) {
                const tag = document.createElement('span');
                tag.className = 'category-manager-tag';
                tag.textContent = 'Default';
                info.appendChild(tag);
            }

            const actions = document.createElement('div');
            actions.className = 'category-manager-actions';

            const countSpan = document.createElement('span');
            countSpan.className = 'category-task-count';
            countSpan.textContent = `${count} ${count === 1 ? 'task' : 'tasks'}`;
            actions.appendChild(countSpan);

            if (!cat.builtin) {
                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'task-action-btn delete-btn';
                delBtn.setAttribute('aria-label', `Delete category ${cat.name}`);
                delBtn.appendChild(createSvg(ICONS.trash, { width: 15, height: 15 }));
                delBtn.addEventListener('click', () => handleDeleteCategory(cat));
                actions.appendChild(delBtn);
            }

            li.appendChild(info);
            li.appendChild(actions);
            dom.categoryManagerList.appendChild(li);
        });
    };

    const openCategoriesModal = () => {
        dom.newCategoryError.hidden = true;
        dom.newCategoryNameInput.classList.remove('is-invalid');
        dom.newCategoryNameInput.value = '';
        renderColorSwatches();
        renderCategoryManager();
        closeSidebar();
        openModal(dom.categoriesModal, dom.newCategoryNameInput);
    };

    const handleAddCategory = (e) => {
        e.preventDefault();
        const name = dom.newCategoryNameInput.value.trim();

        if (!name) {
            dom.newCategoryError.textContent = 'Please enter a category name.';
            dom.newCategoryError.hidden = false;
            dom.newCategoryNameInput.classList.add('is-invalid');
            dom.newCategoryNameInput.focus();
            return;
        }

        const duplicate = state.categories.some((c) => c.name.toLowerCase() === name.toLowerCase());
        if (duplicate) {
            dom.newCategoryError.textContent = 'A category with that name already exists.';
            dom.newCategoryError.hidden = false;
            dom.newCategoryNameInput.classList.add('is-invalid');
            dom.newCategoryNameInput.focus();
            return;
        }

        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
        const newCat = {
            id: `${slug}_${Date.now().toString(36)}`,
            name: name.slice(0, 24),
            color: state.selectedCategoryColor,
            builtin: false,
        };

        state.categories.push(newCat);
        saveCategories();

        dom.newCategoryNameInput.value = '';
        dom.newCategoryError.hidden = true;
        dom.newCategoryNameInput.classList.remove('is-invalid');

        // Rotate default swatch for convenience
        const idx = CATEGORY_COLORS.indexOf(state.selectedCategoryColor);
        state.selectedCategoryColor = CATEGORY_COLORS[(idx + 1) % CATEGORY_COLORS.length];

        populateCategorySelects();
        renderColorSwatches();
        renderCategoryManager();
        renderAll();
        showToast(`Category "${newCat.name}" created.`, 'success');
    };

    const handleDeleteCategory = async (cat) => {
        const taskCount = state.tasks.filter((t) => t.category === cat.id).length;
        const message = taskCount > 0
            ? `Delete "${cat.name}"? Its ${taskCount} ${taskCount === 1 ? 'task' : 'tasks'} will be moved to "Other".`
            : `Delete the custom category "${cat.name}"?`;

        const confirmed = await showConfirmDialog({
            title: 'Delete category?',
            message,
            confirmLabel: 'Delete Category',
        });

        if (!confirmed) return;

        // Reassign affected tasks safely to 'other'
        let reassigned = false;
        state.tasks = state.tasks.map((t) => {
            if (t.category === cat.id) {
                reassigned = true;
                return { ...t, category: 'other', updatedAt: new Date().toISOString() };
            }
            return t;
        });

        state.categories = state.categories.filter((c) => c.id !== cat.id);
        if (state.selectedCategory === cat.id) {
            state.selectedCategory = 'all';
        }

        saveCategories();
        if (reassigned) saveTasks();

        populateCategorySelects();
        renderCategoryManager();
        renderAll();
        showToast(`Category "${cat.name}" deleted.`, 'info');
    };

    /* ======================================================================
       Task CRUD Operations
       ====================================================================== */

    const addTask = ({ title, description = '', priority = 'medium', category = 'personal', dueDate = '' }) => {
        const cleanTitle = title.trim().slice(0, 140);
        if (!cleanTitle) return null;

        const validCatIds = new Set(state.categories.map((c) => c.id));
        const nowIso = new Date().toISOString();
        const task = {
            id: generateId('task'),
            title: cleanTitle,
            description: description.trim().slice(0, 500),
            priority: VALID_PRIORITIES.includes(priority) ? priority : 'medium',
            category: validCatIds.has(category) ? category : 'other',
            dueDate: isValidDateString(dueDate) ? dueDate : '',
            completed: false,
            createdAt: nowIso,
            updatedAt: nowIso,
            completedAt: null,
        };

        state.tasks.unshift(task);
        saveTasks();
        renderAll();
        showToast('Task added successfully.', 'success');
        return task;
    };

    const updateTask = (id, updates) => {
        const idx = state.tasks.findIndex((t) => t.id === id);
        if (idx === -1) return null;

        const validCatIds = new Set(state.categories.map((c) => c.id));
        const existing = state.tasks[idx];
        const cleanTitle = typeof updates.title === 'string' ? updates.title.trim().slice(0, 140) : existing.title;
        if (!cleanTitle) return null;

        const updated = {
            ...existing,
            title: cleanTitle,
            description: typeof updates.description === 'string'
                ? updates.description.trim().slice(0, 500)
                : existing.description,
            priority: VALID_PRIORITIES.includes(updates.priority) ? updates.priority : existing.priority,
            category: validCatIds.has(updates.category) ? updates.category : existing.category,
            dueDate: updates.dueDate === '' || isValidDateString(updates.dueDate)
                ? updates.dueDate
                : existing.dueDate,
            updatedAt: new Date().toISOString(),
        };

        state.tasks[idx] = updated;
        saveTasks();
        renderAll();
        showToast('Task updated.', 'success');
        return updated;
    };

    const toggleTaskCompletion = (id, triggerEl = null) => {
        const idx = state.tasks.findIndex((t) => t.id === id);
        if (idx === -1) return;

        const task = state.tasks[idx];
        const nowCompleted = !task.completed;
        const previousState = { completed: task.completed, completedAt: task.completedAt };

        task.completed = nowCompleted;
        task.completedAt = nowCompleted ? new Date().toISOString() : null;
        task.updatedAt = new Date().toISOString();

        saveTasks();
        renderAll();

        const undoToggle = () => {
            const target = state.tasks.find((t) => t.id === id);
            if (!target) return;
            target.completed = previousState.completed;
            target.completedAt = previousState.completedAt;
            target.updatedAt = new Date().toISOString();
            saveTasks();
            renderAll();
        };

        if (nowCompleted) {
            const remainingPending = state.tasks.filter((t) => !t.completed).length;
            if (remainingPending === 0 && state.tasks.length > 0) {
                launchConfetti(triggerEl, 'grand');
                showToast('All tasks completed! Amazing work!', 'success', {
                    duration: 4500,
                    actionLabel: 'Undo',
                    onAction: undoToggle,
                });
            } else {
                launchConfetti(triggerEl, 'normal');
                showToast('Task completed!', 'success', {
                    duration: 3800,
                    actionLabel: 'Undo',
                    onAction: undoToggle,
                });
            }
        } else {
            showToast('Task moved back to pending.', 'info', {
                duration: 3000,
                actionLabel: 'Undo',
                onAction: undoToggle,
            });
        }
    };

    const deleteTask = async (id, cardEl = null) => {
        const task = state.tasks.find((t) => t.id === id);
        if (!task) return;

        const confirmed = await showConfirmDialog({
            title: 'Delete task?',
            message: `Permanently delete "${task.title}"? This action cannot be undone.`,
            confirmLabel: 'Delete Task',
        });

        if (!confirmed) return;

        const finishDelete = () => {
            state.tasks = state.tasks.filter((t) => t.id !== id);
            saveTasks();
            renderAll();
            showToast('Task permanently deleted.', 'info');
        };

        if (cardEl && document.body.contains(cardEl) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            cardEl.classList.add('is-removing');
            window.setTimeout(finishDelete, 200);
        } else {
            finishDelete();
        }
    };

    const clearCompletedTasks = async () => {
        const completedCount = state.tasks.filter((t) => t.completed).length;
        if (completedCount === 0) return;

        const confirmed = await showConfirmDialog({
            title: 'Clear completed tasks?',
            message: `Permanently remove all ${completedCount} completed ${completedCount === 1 ? 'task' : 'tasks'}? This cannot be undone.`,
            confirmLabel: `Clear ${completedCount}`,
        });

        if (!confirmed) return;

        state.tasks = state.tasks.filter((t) => !t.completed);
        saveTasks();
        renderAll();
        showToast(`Cleared ${completedCount} completed ${completedCount === 1 ? 'task' : 'tasks'}.`, 'success');
    };

    /* ======================================================================
       Add / Edit Task Modal
       ====================================================================== */

    const setModalPriority = (priority) => {
        state.selectedModalPriority = VALID_PRIORITIES.includes(priority) ? priority : 'medium';
        dom.taskPriorityGroup.querySelectorAll('.priority-option').forEach((btn) => {
            const isActive = btn.dataset.priority === state.selectedModalPriority;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-checked', String(isActive));
        });
    };

    const updateDescCounter = () => {
        dom.taskDescCount.textContent = `${dom.taskDescInput.value.length} / 500`;
    };

    const clearTaskFormErrors = () => {
        dom.taskTitleError.hidden = true;
        dom.taskTitleInput.classList.remove('is-invalid');
    };

    const openTaskModal = ({ task = null, prefill = null } = {}) => {
        populateCategorySelects();
        clearTaskFormErrors();
        closeSidebar();

        if (task) {
            dom.taskModalTitle.textContent = 'Edit Task';
            dom.saveTaskBtn.textContent = 'Save Changes';
            dom.taskIdInput.value = task.id;
            dom.taskTitleInput.value = task.title;
            dom.taskDescInput.value = task.description || '';
            dom.taskCategorySelect.value = getCategoryById(task.category).id;
            dom.taskDueDateInput.value = task.dueDate || '';
            setModalPriority(task.priority);

            dom.taskCreatedAtText.textContent = `Created: ${formatDateTimeShort(task.createdAt)}`;
            dom.taskUpdatedAtText.textContent = task.updatedAt !== task.createdAt
                ? `Updated: ${formatDateTimeShort(task.updatedAt)}`
                : '';
            dom.taskMetaRow.hidden = false;
        } else {
            dom.taskModalTitle.textContent = 'New Task';
            dom.saveTaskBtn.textContent = 'Create Task';
            dom.taskIdInput.value = '';
            dom.taskTitleInput.value = prefill?.title || '';
            dom.taskDescInput.value = '';
            const defaultCat = prefill?.category
                || (state.selectedCategory !== 'all' ? state.selectedCategory : 'personal');
            dom.taskCategorySelect.value = getCategoryById(defaultCat).id;
            dom.taskDueDateInput.value = prefill?.dueDate
                || (state.view === 'today' ? getLocalDateString() : '');
            setModalPriority(prefill?.priority || 'medium');
            dom.taskMetaRow.hidden = true;
        }

        updateDescCounter();
        openModal(dom.taskModal, dom.taskTitleInput);
    };

    const handleTaskFormSubmit = (e) => {
        e.preventDefault();
        const title = dom.taskTitleInput.value.trim();

        if (!title) {
            dom.taskTitleError.textContent = 'Task title cannot be empty.';
            dom.taskTitleError.hidden = false;
            dom.taskTitleInput.classList.add('is-invalid');
            dom.taskTitleInput.focus();
            return;
        }

        const payload = {
            title,
            description: dom.taskDescInput.value,
            category: dom.taskCategorySelect.value,
            priority: state.selectedModalPriority,
            dueDate: dom.taskDueDateInput.value,
        };

        const editId = dom.taskIdInput.value;
        if (editId) {
            updateTask(editId, payload);
        } else {
            addTask(payload);
            // Clear quick-add if user expanded from quick-add
            dom.quickAddInput.value = '';
            dom.quickAddError.hidden = true;
        }

        closeModal(dom.taskModal);
    };

    /* ======================================================================
       Filtering & Sorting
       ====================================================================== */

    const getFilteredAndSortedTasks = () => {
        const query = state.searchQuery.trim().toLowerCase();

        const filtered = state.tasks.filter((task) => {
            // 1. Status / smart view filter
            switch (state.view) {
                case 'today':
                    if (!isTaskDueToday(task)) return false;
                    break;
                case 'upcoming':
                    if (!isTaskUpcoming(task)) return false;
                    break;
                case 'pending':
                    if (task.completed) return false;
                    break;
                case 'overdue':
                    if (!isTaskOverdue(task)) return false;
                    break;
                case 'completed':
                    if (!task.completed) return false;
                    break;
                case 'all':
                default:
                    break;
            }

            // 2. Category filter
            if (state.selectedCategory !== 'all' && task.category !== state.selectedCategory) {
                return false;
            }

            // 3. Priority filter
            if (state.priorityFilter !== 'all' && task.priority !== state.priorityFilter) {
                return false;
            }

            // 4. Search query (title, description, category name)
            if (query) {
                const catName = getCategoryById(task.category).name.toLowerCase();
                const haystack = `${task.title} ${task.description} ${catName}`.toLowerCase();
                if (!haystack.includes(query)) return false;
            }

            return true;
        });

        filtered.sort((a, b) => {
            switch (state.sortBy) {
                case 'oldest':
                    return new Date(a.createdAt) - new Date(b.createdAt);
                case 'due-asc': {
                    const aHas = isValidDateString(a.dueDate);
                    const bHas = isValidDateString(b.dueDate);
                    if (aHas && bHas && a.dueDate !== b.dueDate) {
                        return a.dueDate.localeCompare(b.dueDate);
                    }
                    if (aHas !== bHas) return aHas ? -1 : 1;
                    return (PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority])
                        || (new Date(b.createdAt) - new Date(a.createdAt));
                }
                case 'priority-desc':
                    return (PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority])
                        || (new Date(b.createdAt) - new Date(a.createdAt));
                case 'title-asc':
                    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
                case 'title-desc':
                    return b.title.localeCompare(a.title, undefined, { sensitivity: 'base' });
                case 'newest':
                default:
                    return new Date(b.createdAt) - new Date(a.createdAt);
            }
        });

        return filtered;
    };

    const setView = (view) => {
        if (!Object.prototype.hasOwnProperty.call(VIEW_TITLES, view)) return;
        state.view = view;
        dom.statusFilter.value = view;
        closeSidebar();
        renderAll();
    };

    const setCategoryFilter = (catId) => {
        state.selectedCategory = catId;
        closeSidebar();
        renderAll();
    };

    const resetAllFilters = () => {
        state.view = 'all';
        state.selectedCategory = 'all';
        state.priorityFilter = 'all';
        state.searchQuery = '';
        dom.searchInput.value = '';
        dom.statusFilter.value = 'all';
        dom.priorityFilter.value = 'all';
        renderAll();
    };

    /* ======================================================================
       Rendering Functions
       ====================================================================== */

    const renderStats = () => {
        const total = state.tasks.length;
        const completed = state.tasks.filter((t) => t.completed).length;
        const pending = total - completed;
        const overdue = state.tasks.filter(isTaskOverdue).length;
        const todayCount = state.tasks.filter(isTaskDueToday).length;
        const upcomingCount = state.tasks.filter(isTaskUpcoming).length;
        const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

        dom.statTotal.textContent = String(total);
        dom.statCompleted.textContent = String(completed);
        dom.statPending.textContent = String(pending);
        dom.statOverdue.textContent = String(overdue);

        // Sidebar counts
        dom.countViewAll.textContent = String(total);
        dom.countViewToday.textContent = String(todayCount);
        dom.countViewUpcoming.textContent = String(upcomingCount);
        dom.countViewPending.textContent = String(pending);
        dom.countViewOverdue.textContent = String(overdue);
        dom.countViewCompleted.textContent = String(completed);

        // Highlight active stat card
        dom.statCardTotal.classList.toggle('active-stat', state.view === 'all');
        dom.statCardCompleted.classList.toggle('active-stat', state.view === 'completed');
        dom.statCardPending.classList.toggle('active-stat', state.view === 'pending');
        dom.statCardOverdue.classList.toggle('active-stat', state.view === 'overdue');

        // Progress card
        dom.progressPercent.textContent = `${percent}%`;
        dom.progressSubtitle.textContent = total === 0
            ? 'No tasks yet — add one below to start tracking progress'
            : `${completed} of ${total} ${total === 1 ? 'task' : 'tasks'} completed`;
        dom.progressBarFill.style.width = `${percent}%`;
        dom.progressBarTrack.setAttribute('aria-valuenow', String(percent));

        // Priority breakdown of pending tasks
        const pendingHigh = state.tasks.filter((t) => !t.completed && t.priority === 'high').length;
        const pendingMed = state.tasks.filter((t) => !t.completed && t.priority === 'medium').length;
        const pendingLow = state.tasks.filter((t) => !t.completed && t.priority === 'low').length;

        dom.priorityBreakdown.innerHTML = '';
        [
            { label: 'High pending', count: pendingHigh, cls: 'priority-dot-high' },
            { label: 'Medium pending', count: pendingMed, cls: 'priority-dot-medium' },
            { label: 'Low pending', count: pendingLow, cls: 'priority-dot-low' },
        ].forEach(({ label, count, cls }) => {
            const item = document.createElement('span');
            item.className = 'breakdown-item';
            const dot = document.createElement('span');
            dot.className = `priority-dot ${cls}`;
            const txt = document.createElement('span');
            txt.textContent = `${count} ${label}`;
            item.appendChild(dot);
            item.appendChild(txt);
            dom.priorityBreakdown.appendChild(item);
        });

        // Clear completed button
        dom.clearCompletedBtn.hidden = completed === 0;
        dom.clearCompletedCount.textContent = String(completed);

        // Overdue banner
        if (overdue > 0 && !state.overdueBannerDismissed && state.view !== 'overdue') {
            dom.overdueBannerText.textContent = overdue === 1
                ? 'Reminder: You have 1 overdue task that needs attention.'
                : `Reminder: You have ${overdue} overdue tasks that need attention.`;
            dom.overdueBanner.hidden = false;
        } else {
            dom.overdueBanner.hidden = true;
        }
    };

    const renderSidebarNav = () => {
        dom.navViews.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.view === state.view);
        });

        dom.categoryList.innerHTML = '';

        // "All Categories" button
        const allCatBtn = document.createElement('button');
        allCatBtn.type = 'button';
        allCatBtn.className = `nav-item${state.selectedCategory === 'all' ? ' active' : ''}`;
        const allLeft = document.createElement('span');
        allLeft.className = 'nav-item-left';
        const allDot = document.createElement('span');
        allDot.className = 'category-dot';
        allDot.style.background = 'linear-gradient(135deg, #3454D1, #0D9488)';
        const allLabel = document.createElement('span');
        allLabel.textContent = 'All Categories';
        allLeft.appendChild(allDot);
        allLeft.appendChild(allLabel);
        const allCount = document.createElement('span');
        allCount.className = 'nav-badge';
        allCount.textContent = String(state.tasks.length);
        allCatBtn.appendChild(allLeft);
        allCatBtn.appendChild(allCount);
        allCatBtn.addEventListener('click', () => setCategoryFilter('all'));
        dom.categoryList.appendChild(allCatBtn);

        state.categories.forEach((cat) => {
            const count = state.tasks.filter((t) => t.category === cat.id).length;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `nav-item${state.selectedCategory === cat.id ? ' active' : ''}`;

            const left = document.createElement('span');
            left.className = 'nav-item-left';

            const dot = document.createElement('span');
            dot.className = 'category-dot';
            dot.style.backgroundColor = cat.color;

            const label = document.createElement('span');
            label.textContent = cat.name;

            left.appendChild(dot);
            left.appendChild(label);

            const badge = document.createElement('span');
            badge.className = 'nav-badge';
            badge.textContent = String(count);

            btn.appendChild(left);
            btn.appendChild(badge);
            btn.addEventListener('click', () => setCategoryFilter(cat.id));
            dom.categoryList.appendChild(btn);
        });
    };

    const renderActiveFilters = () => {
        const chips = [];
        if (state.view !== 'all') {
            chips.push({ label: `Status: ${VIEW_TITLES[state.view]}`, onRemove: () => setView('all') });
        }
        if (state.selectedCategory !== 'all') {
            const cat = getCategoryById(state.selectedCategory);
            chips.push({ label: `Category: ${cat.name}`, onRemove: () => setCategoryFilter('all') });
        }
        if (state.priorityFilter !== 'all') {
            chips.push({
                label: `Priority: ${PRIORITY_LABEL[state.priorityFilter]}`,
                onRemove: () => {
                    state.priorityFilter = 'all';
                    dom.priorityFilter.value = 'all';
                    renderAll();
                },
            });
        }
        if (state.searchQuery.trim()) {
            chips.push({
                label: `Search: "${state.searchQuery.trim()}"`,
                onRemove: () => {
                    state.searchQuery = '';
                    dom.searchInput.value = '';
                    renderAll();
                },
            });
        }

        dom.searchBox.classList.toggle('has-value', Boolean(state.searchQuery.length));
        dom.clearSearchBtn.hidden = !state.searchQuery.length;

        dom.activeFilterChips.innerHTML = '';
        chips.forEach(({ label, onRemove }) => {
            const chip = document.createElement('span');
            chip.className = 'filter-chip';
            const text = document.createElement('span');
            text.textContent = label;
            const rm = document.createElement('button');
            rm.type = 'button';
            rm.setAttribute('aria-label', `Remove filter ${label}`);
            rm.textContent = '×';
            rm.addEventListener('click', onRemove);
            chip.appendChild(text);
            chip.appendChild(rm);
            dom.activeFilterChips.appendChild(chip);
        });

        dom.activeFiltersBar.hidden = chips.length === 0;
    };

    const createTaskCardElement = (task) => {
        const overdue = isTaskOverdue(task);
        const dueToday = isTaskDueToday(task);
        const dueTomorrow = !task.completed && task.dueDate === addDaysToToday(1);
        const category = getCategoryById(task.category);

        const li = document.createElement('li');
        li.className = 'task-card';
        if (task.completed) li.classList.add('is-completed');
        if (overdue) li.classList.add('is-overdue');
        li.dataset.id = task.id;
        li.dataset.priority = task.priority;

        // Checkbox button
        const checkBtn = document.createElement('button');
        checkBtn.type = 'button';
        checkBtn.className = 'task-check-btn';
        checkBtn.setAttribute('aria-label', task.completed ? `Mark "${task.title}" as pending` : `Mark "${task.title}" as completed`);
        checkBtn.setAttribute('aria-pressed', String(task.completed));
        checkBtn.appendChild(createSvg(ICONS.check, { width: 13, height: 13, strokeWidth: 3 }));
        checkBtn.addEventListener('click', () => toggleTaskCompletion(task.id, checkBtn));

        // Content block
        const content = document.createElement('div');
        content.className = 'task-content';

        const titleEl = document.createElement('div');
        titleEl.className = 'task-title';
        titleEl.textContent = task.title;
        titleEl.addEventListener('click', () => toggleTaskCompletion(task.id, checkBtn));
        content.appendChild(titleEl);

        if (task.description) {
            const descEl = document.createElement('p');
            descEl.className = 'task-description';
            descEl.textContent = task.description;
            content.appendChild(descEl);
        }

        // Metadata badges
        const meta = document.createElement('div');
        meta.className = 'task-meta';

        // Priority badge
        const prioBadge = document.createElement('span');
        prioBadge.className = `badge badge-priority-${task.priority}`;
        const prioDot = document.createElement('span');
        prioDot.className = `priority-dot priority-dot-${task.priority}`;
        const prioText = document.createElement('span');
        prioText.textContent = PRIORITY_LABEL[task.priority];
        prioBadge.appendChild(prioDot);
        prioBadge.appendChild(prioText);
        meta.appendChild(prioBadge);

        // Category badge
        const catBadge = document.createElement('span');
        catBadge.className = 'badge badge-category';
        const catDot = document.createElement('span');
        catDot.className = 'category-dot';
        catDot.style.backgroundColor = category.color;
        catDot.style.width = '8px';
        catDot.style.height = '8px';
        const catText = document.createElement('span');
        catText.textContent = category.name;
        catBadge.appendChild(catDot);
        catBadge.appendChild(catText);
        meta.appendChild(catBadge);

        // Due date badge
        if (task.dueDate) {
            const formatted = formatDueDate(task.dueDate);
            if (formatted) {
                const dateBadge = document.createElement('span');
                dateBadge.className = 'badge badge-date';
                if (overdue) dateBadge.classList.add('badge-date-overdue');
                else if (dueToday) dateBadge.classList.add('badge-date-today');
                else if (dueTomorrow) dateBadge.classList.add('badge-date-soon');

                dateBadge.appendChild(createSvg(overdue ? ICONS.alert : ICONS.calendar, { width: 12, height: 12, strokeWidth: 2.2 }));
                const dateText = document.createElement('span');
                dateText.textContent = overdue ? `Overdue · ${formatted}` : formatted;
                dateBadge.appendChild(dateText);
                meta.appendChild(dateBadge);
            }
        }

        // Created date label
        const createdEl = document.createElement('span');
        createdEl.className = 'task-created';
        createdEl.title = `Created on ${formatDateTimeShort(task.createdAt)}`;
        createdEl.textContent = formatRelativeCreated(task.createdAt);
        meta.appendChild(createdEl);

        content.appendChild(meta);

        // Action buttons (Edit & Delete)
        const actions = document.createElement('div');
        actions.className = 'task-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'task-action-btn';
        editBtn.title = 'Edit task';
        editBtn.setAttribute('aria-label', `Edit "${task.title}"`);
        editBtn.appendChild(createSvg(ICONS.edit, { width: 16, height: 16 }));
        editBtn.addEventListener('click', () => openTaskModal({ task }));

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'task-action-btn delete-btn';
        deleteBtn.title = 'Delete task';
        deleteBtn.setAttribute('aria-label', `Delete "${task.title}"`);
        deleteBtn.appendChild(createSvg(ICONS.trash, { width: 16, height: 16 }));
        deleteBtn.addEventListener('click', () => deleteTask(task.id, li));

        actions.appendChild(editBtn);
        actions.appendChild(deleteBtn);

        li.appendChild(checkBtn);
        li.appendChild(content);
        li.appendChild(actions);

        return li;
    };

    const renderEmptyState = (hasActiveFilters) => {
        dom.emptyStateIllustration.innerHTML = '';

        if (state.tasks.length === 0) {
            dom.emptyStateIllustration.appendChild(createSvg(ICONS.emptyInbox, { width: 32, height: 32, strokeWidth: 1.7 }));
            dom.emptyStateTitle.textContent = 'Your task list is empty';
            dom.emptyStateSubtitle.textContent = 'Create your first task using the quick-add bar above or open the detailed task modal.';
            dom.emptyStateActionBtn.textContent = 'Create First Task';
            dom.emptyStateActionBtn.onclick = () => openTaskModal();
            dom.emptyStateActionBtn.hidden = false;
        } else if (hasActiveFilters && (state.searchQuery.trim() || state.priorityFilter !== 'all' || state.selectedCategory !== 'all')) {
            dom.emptyStateIllustration.appendChild(createSvg(ICONS.emptySearch, { width: 30, height: 30, strokeWidth: 1.8 }));
            dom.emptyStateTitle.textContent = 'No matching tasks found';
            dom.emptyStateSubtitle.textContent = 'Try adjusting your search query, category, or priority filters.';
            dom.emptyStateActionBtn.textContent = 'Reset Filters';
            dom.emptyStateActionBtn.onclick = resetAllFilters;
            dom.emptyStateActionBtn.hidden = false;
        } else if (state.view === 'overdue') {
            dom.emptyStateIllustration.appendChild(createSvg(ICONS.emptyCelebrate, { width: 32, height: 32, strokeWidth: 1.8 }));
            dom.emptyStateTitle.textContent = 'No overdue tasks';
            dom.emptyStateSubtitle.textContent = 'Awesome work staying ahead of your deadlines.';
            dom.emptyStateActionBtn.textContent = 'View All Tasks';
            dom.emptyStateActionBtn.onclick = () => setView('all');
            dom.emptyStateActionBtn.hidden = false;
        } else if (state.view === 'pending' || state.view === 'today') {
            dom.emptyStateIllustration.appendChild(createSvg(ICONS.emptyCelebrate, { width: 32, height: 32, strokeWidth: 1.8 }));
            dom.emptyStateTitle.textContent = state.view === 'today' ? 'Nothing due today' : 'All caught up!';
            dom.emptyStateSubtitle.textContent = state.view === 'today'
                ? 'Enjoy the breathing room or schedule a task for today.'
                : 'Every task on your list is completed.';
            dom.emptyStateActionBtn.textContent = 'Add New Task';
            dom.emptyStateActionBtn.onclick = () => openTaskModal();
            dom.emptyStateActionBtn.hidden = false;
        } else if (state.view === 'completed') {
            dom.emptyStateIllustration.appendChild(createSvg(ICONS.clock, { width: 30, height: 30, strokeWidth: 1.8 }));
            dom.emptyStateTitle.textContent = 'No completed tasks yet';
            dom.emptyStateSubtitle.textContent = 'Check off a task to see it celebrated and tracked here.';
            dom.emptyStateActionBtn.textContent = 'View Pending Tasks';
            dom.emptyStateActionBtn.onclick = () => setView('pending');
            dom.emptyStateActionBtn.hidden = false;
        } else {
            dom.emptyStateIllustration.appendChild(createSvg(ICONS.emptyInbox, { width: 32, height: 32, strokeWidth: 1.7 }));
            dom.emptyStateTitle.textContent = 'No upcoming tasks';
            dom.emptyStateSubtitle.textContent = 'Add a future due date to any task to plan ahead.';
            dom.emptyStateActionBtn.textContent = 'Add Task';
            dom.emptyStateActionBtn.onclick = () => openTaskModal();
            dom.emptyStateActionBtn.hidden = false;
        }

        dom.emptyState.hidden = false;
    };

    const renderTaskList = () => {
        const visibleTasks = getFilteredAndSortedTasks();
        const headingBase = VIEW_TITLES[state.view] || 'Tasks';
        dom.listSectionTitle.textContent = state.selectedCategory !== 'all'
            ? `${headingBase} · ${getCategoryById(state.selectedCategory).name}`
            : headingBase;
        dom.visibleTaskSummary.textContent = `${visibleTasks.length} ${visibleTasks.length === 1 ? 'task' : 'tasks'}`;

        dom.listContainer.innerHTML = '';

        if (visibleTasks.length === 0) {
            const hasFilters = state.view !== 'all'
                || state.selectedCategory !== 'all'
                || state.priorityFilter !== 'all'
                || Boolean(state.searchQuery.trim());
            renderEmptyState(hasFilters);
            return;
        }

        dom.emptyState.hidden = true;
        const fragment = document.createDocumentFragment();
        visibleTasks.forEach((task) => fragment.appendChild(createTaskCardElement(task)));
        dom.listContainer.appendChild(fragment);
    };

    const renderAll = () => {
        renderStats();
        renderSidebarNav();
        renderActiveFilters();
        renderTaskList();
    };

    /* ======================================================================
       Event Binding
       ====================================================================== */

    const bindEvents = () => {
        // Mobile drawer
        dom.mobileMenuBtn.addEventListener('click', openSidebar);
        dom.closeSidebarBtn.addEventListener('click', closeSidebar);
        dom.sidebarBackdrop.addEventListener('click', closeSidebar);

        // Theme toggles
        [dom.themeToggleSidebar, dom.themeToggleDesktop, dom.themeToggleMobile].forEach((btn) => {
            btn.addEventListener('click', toggleTheme);
        });

        // New Task triggers
        [dom.sidebarNewTaskBtn, dom.desktopNewTaskBtn, dom.mobileNewTaskBtn].forEach((btn) => {
            btn.addEventListener('click', () => openTaskModal());
        });

        // Shortcuts modal
        dom.shortcutsBtn.addEventListener('click', () => openModal(dom.shortcutsModal, dom.closeShortcutsBtn));
        dom.closeShortcutsBtn.addEventListener('click', () => closeModal(dom.shortcutsModal));

        // Sidebar view navigation
        dom.navViews.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
            btn.addEventListener('click', () => setView(btn.dataset.view));
        });

        // Stat card quick filtering
        [dom.statCardTotal, dom.statCardCompleted, dom.statCardPending, dom.statCardOverdue].forEach((card) => {
            card.addEventListener('click', () => setView(card.dataset.statView));
        });

        // Overdue banner actions
        dom.reviewOverdueBtn.addEventListener('click', () => setView('overdue'));
        dom.dismissOverdueBannerBtn.addEventListener('click', () => {
            state.overdueBannerDismissed = true;
            dom.overdueBanner.hidden = true;
        });

        // Category management modal
        dom.manageCategoriesBtn.addEventListener('click', openCategoriesModal);
        dom.openAddCategoryBtn.addEventListener('click', openCategoriesModal);
        dom.closeCategoriesModalBtn.addEventListener('click', () => closeModal(dom.categoriesModal));
        dom.doneCategoriesModalBtn.addEventListener('click', () => closeModal(dom.categoriesModal));
        dom.addCategoryForm.addEventListener('submit', handleAddCategory);
        dom.newCategoryNameInput.addEventListener('input', () => {
            dom.newCategoryError.hidden = true;
            dom.newCategoryNameInput.classList.remove('is-invalid');
        });

        // Quick Add form
        dom.quickAddForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const title = dom.quickAddInput.value.trim();
            if (!title) {
                dom.quickAddError.textContent = 'Please write a task before adding.';
                dom.quickAddError.hidden = false;
                dom.quickAddInput.focus();
                return;
            }
            dom.quickAddError.hidden = true;
            addTask({
                title,
                priority: dom.quickAddPriority.value,
                category: dom.quickAddCategory.value,
                dueDate: dom.quickAddDueDate.value,
            });
            dom.quickAddInput.value = '';
            dom.quickAddDueDate.value = '';
            dom.quickAddPriority.value = 'medium';
            dom.quickAddInput.focus();
        });

        dom.quickAddInput.addEventListener('input', () => {
            if (!dom.quickAddError.hidden && dom.quickAddInput.value.trim()) {
                dom.quickAddError.hidden = true;
            }
        });

        dom.quickAddExpandBtn.addEventListener('click', () => {
            openTaskModal({
                prefill: {
                    title: dom.quickAddInput.value.trim(),
                    priority: dom.quickAddPriority.value,
                    category: dom.quickAddCategory.value,
                    dueDate: dom.quickAddDueDate.value,
                },
            });
        });

        // Search, Filter & Sort
        dom.searchInput.addEventListener('input', () => {
            state.searchQuery = dom.searchInput.value;
            renderActiveFilters();
            renderTaskList();
        });

        dom.clearSearchBtn.addEventListener('click', () => {
            state.searchQuery = '';
            dom.searchInput.value = '';
            dom.searchInput.focus();
            renderActiveFilters();
            renderTaskList();
        });

        dom.statusFilter.addEventListener('change', () => setView(dom.statusFilter.value));

        dom.priorityFilter.addEventListener('change', () => {
            state.priorityFilter = dom.priorityFilter.value;
            renderAll();
        });

        dom.sortSelect.addEventListener('change', () => {
            state.sortBy = dom.sortSelect.value;
            renderTaskList();
        });

        dom.resetFiltersBtn.addEventListener('click', resetAllFilters);
        dom.clearCompletedBtn.addEventListener('click', clearCompletedTasks);

        // Task Modal events
        dom.closeTaskModalBtn.addEventListener('click', () => closeModal(dom.taskModal));
        dom.cancelTaskModalBtn.addEventListener('click', () => closeModal(dom.taskModal));
        dom.taskForm.addEventListener('submit', handleTaskFormSubmit);
        dom.taskTitleInput.addEventListener('input', clearTaskFormErrors);
        dom.taskDescInput.addEventListener('input', updateDescCounter);

        dom.taskPriorityGroup.querySelectorAll('.priority-option').forEach((btn) => {
            btn.addEventListener('click', () => setModalPriority(btn.dataset.priority));
        });

        document.querySelectorAll('[data-date-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.datePreset;
                if (preset === 'today') dom.taskDueDateInput.value = getLocalDateString();
                else if (preset === 'tomorrow') dom.taskDueDateInput.value = addDaysToToday(1);
                else if (preset === 'next-week') dom.taskDueDateInput.value = addDaysToToday(7);
                else if (preset === 'clear') dom.taskDueDateInput.value = '';
            });
        });

        // Confirm modal events
        dom.confirmOkBtn.addEventListener('click', () => resolveConfirmDialog(true));
        dom.confirmCancelBtn.addEventListener('click', () => resolveConfirmDialog(false));
        dom.closeConfirmModalBtn.addEventListener('click', () => resolveConfirmDialog(false));

        // Backdrop click closes modals
        [
            [dom.taskModal, () => closeModal(dom.taskModal)],
            [dom.categoriesModal, () => closeModal(dom.categoriesModal)],
            [dom.shortcutsModal, () => closeModal(dom.shortcutsModal)],
            [dom.confirmModal, () => resolveConfirmDialog(false)],
        ].forEach(([overlay, handler]) => {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) handler();
            });
        });

        // Global Keyboard Shortcuts
        document.addEventListener('keydown', (e) => {
            const target = e.target;
            const isTyping = target && (
                target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' ||
                target.tagName === 'SELECT' ||
                target.isContentEditable
            );

            if (e.key === 'Escape') {
                const openM = getAnyOpenModal();
                if (openM === dom.confirmModal) {
                    resolveConfirmDialog(false);
                } else if (openM) {
                    closeModal(openM);
                } else if (dom.sidebar.classList.contains('open')) {
                    closeSidebar();
                } else if (state.searchQuery) {
                    state.searchQuery = '';
                    dom.searchInput.value = '';
                    renderAll();
                }
                return;
            }

            if (isTyping || e.ctrlKey || e.metaKey || e.altKey || getAnyOpenModal()) {
                return;
            }

            const key = e.key.toLowerCase();
            if (key === 'n') {
                e.preventDefault();
                openTaskModal();
            } else if (e.key === '/') {
                e.preventDefault();
                dom.searchInput.focus();
            } else if (key === 't') {
                e.preventDefault();
                toggleTheme();
            } else if (e.key === '?') {
                e.preventDefault();
                openModal(dom.shortcutsModal, dom.closeShortcutsBtn);
            }
        });

        // Keep tabs in sync if tasks/theme/categories change in another tab
        window.addEventListener('storage', (e) => {
            if (e.key === STORAGE_KEYS.THEME && (e.newValue === 'dark' || e.newValue === 'light')) {
                applyTheme(e.newValue, false);
            } else if (e.key === STORAGE_KEYS.TASKS || e.key === STORAGE_KEYS.CATEGORIES) {
                loadData();
                populateCategorySelects();
                renderAll();
            }
        });
    };

    /* ======================================================================
       Bootstrap Application
       ====================================================================== */

    const init = () => {
        loadTheme();
        loadData();
        updateGreeting();
        scheduleMidnightRefresh();
        populateCategorySelects();
        bindEvents();
        renderAll();

        if (state.migratedLegacyCount > 0) {
            showToast(
                `Imported ${state.migratedLegacyCount} existing ${state.migratedLegacyCount === 1 ? 'task' : 'tasks'} from your previous list!`,
                'info',
                { duration: 4500 }
            );
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

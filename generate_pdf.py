from fpdf import FPDF
import os

class PDF(FPDF):
    def header(self):
        self.set_fill_color(37, 99, 235)  # primary blue
        self.rect(0, 0, 210, 18, 'F')
        self.set_font('Helvetica', 'B', 13)
        self.set_text_color(255, 255, 255)
        self.set_xy(0, 4)
        self.cell(210, 10, 'Smart Expense Tracker  |  Local Setup Guide', align='C')
        self.set_text_color(0, 0, 0)
        self.ln(16)

    def footer(self):
        self.set_y(-13)
        self.set_font('Helvetica', 'I', 8)
        self.set_text_color(150, 150, 150)
        self.cell(0, 10, f'Page {self.page_no()}', align='C')

    # ── Helpers ──────────────────────────────────────────────────────────────
    def section_title(self, title):
        self.ln(4)
        self.set_fill_color(239, 246, 255)
        self.set_draw_color(37, 99, 235)
        self.set_line_width(0.6)
        self.set_font('Helvetica', 'B', 11)
        self.set_text_color(29, 78, 216)
        self.cell(0, 9, f'  {title}', border='L', fill=True, ln=True)
        self.set_text_color(0, 0, 0)
        self.set_line_width(0.2)
        self.ln(2)

    def step_badge(self, number, label):
        self.ln(2)
        self.set_fill_color(37, 99, 235)
        self.set_text_color(255, 255, 255)
        self.set_font('Helvetica', 'B', 9)
        self.cell(22, 7, f' Step {number}', fill=True, border=0)
        self.set_fill_color(219, 234, 254)
        self.set_text_color(29, 78, 216)
        self.set_font('Helvetica', 'B', 9)
        self.cell(0, 7, f'  {label}', fill=True, border=0, ln=True)
        self.set_text_color(0, 0, 0)
        self.ln(1)

    def body(self, txt):
        self.set_font('Helvetica', '', 9.5)
        self.set_text_color(55, 65, 81)
        self.multi_cell(0, 5.5, txt)
        self.set_text_color(0, 0, 0)
        self.ln(1)

    def code_block(self, lines):
        self.set_fill_color(17, 24, 39)
        self.set_text_color(134, 239, 172)
        self.set_font('Courier', '', 8.5)
        self.ln(1)
        pad = 4
        for line in lines:
            self.set_x(14)
            self.cell(0, 5.5, f'  {line}', fill=True, border=0, ln=True)
        self.set_fill_color(255, 255, 255)
        self.set_text_color(0, 0, 0)
        self.ln(2)

    def info_box(self, text, color=(254, 243, 199), text_color=(120, 53, 15)):
        self.ln(1)
        self.set_fill_color(*color)
        self.set_text_color(*text_color)
        self.set_font('Helvetica', 'B', 9)
        self.multi_cell(0, 5.5, f'  {text}', fill=True)
        self.set_text_color(0, 0, 0)
        self.ln(1)

    def checklist(self, items):
        self.set_font('Helvetica', '', 9.5)
        self.set_text_color(55, 65, 81)
        for item in items:
            self.set_x(14)
            self.cell(6, 6, chr(252), ln=0)   # checkmark-like character
            self.multi_cell(0, 6, item)
        self.set_text_color(0, 0, 0)
        self.ln(1)

    def bullet(self, items):
        self.set_font('Helvetica', '', 9.5)
        self.set_text_color(55, 65, 81)
        for item in items:
            self.set_x(14)
            self.cell(5, 6, '-', ln=0)
            self.multi_cell(0, 6, item)
        self.set_text_color(0, 0, 0)
        self.ln(1)

    def table(self, headers, rows, col_widths):
        # Header row
        self.set_fill_color(37, 99, 235)
        self.set_text_color(255, 255, 255)
        self.set_font('Helvetica', 'B', 9)
        for h, w in zip(headers, col_widths):
            self.cell(w, 7, f' {h}', border=0, fill=True)
        self.ln()
        # Data rows
        self.set_font('Helvetica', '', 9)
        for i, row in enumerate(rows):
            self.set_fill_color(249, 250, 251) if i % 2 == 0 else self.set_fill_color(255, 255, 255)
            self.set_text_color(55, 65, 81)
            for val, w in zip(row, col_widths):
                self.cell(w, 6.5, f' {val}', border=0, fill=True)
            self.ln()
        self.set_text_color(0, 0, 0)
        self.ln(3)


# ── Build PDF ─────────────────────────────────────────────────────────────────
pdf = PDF()
pdf.set_auto_page_break(auto=True, margin=18)
pdf.add_page()
pdf.set_margins(14, 22, 14)

# ── Cover summary ──────────────────────────────────────────────────────────────
pdf.set_font('Helvetica', 'B', 16)
pdf.set_text_color(17, 24, 39)
pdf.ln(2)
pdf.cell(0, 10, 'Local Development Setup Guide', ln=True)
pdf.set_font('Helvetica', '', 10)
pdf.set_text_color(107, 114, 128)
pdf.cell(0, 6, 'Step-by-step instructions to run the project on your machine', ln=True)
pdf.ln(4)

pdf.table(
    ['Service', 'Port', 'URL'],
    [
        ['Frontend (React)', '3000', 'http://localhost:3000'],
        ['Backend (Express)', '5000', 'http://localhost:5000'],
        ['MongoDB', '27017', 'localhost:27017'],
    ],
    [60, 35, 87]
)

# ── Prerequisites ─────────────────────────────────────────────────────────────
pdf.section_title('Prerequisites Check')
pdf.body('Open Command Prompt or PowerShell and run:')
pdf.code_block([
    'node --version      # Must be v18 or higher',
    'npm  --version      # Must be v9  or higher',
])
pdf.body('If Node.js is not installed, download the LTS version from https://nodejs.org and install with all defaults.')

# ── Step 1 ────────────────────────────────────────────────────────────────────
pdf.step_badge(1, 'Start MongoDB')
pdf.body('MongoDB must be running before starting the backend. Choose one option:')

pdf.set_font('Helvetica', 'B', 9.5)
pdf.set_text_color(55, 65, 81)
pdf.cell(0, 6, '  Option A  -  MongoDB installed as a Windows Service:', ln=True)
pdf.set_text_color(0,0,0)
pdf.code_block([
    'Press Win + R  ->  type: services.msc  ->  Enter',
    'Find "MongoDB" in the list  ->  Right-click  ->  Start',
])

pdf.set_font('Helvetica', 'B', 9.5)
pdf.set_text_color(55, 65, 81)
pdf.cell(0, 6, '  Option B  -  Via Docker Desktop:', ln=True)
pdf.set_text_color(0,0,0)
pdf.code_block([
    '# Open Docker Desktop first, then:',
    'docker start expense_mongo_local',
    '',
    '# If container does not exist yet:',
    'docker run -d --name expense_mongo_local -p 27017:27017 mongo:7',
])

# ── Step 2 ────────────────────────────────────────────────────────────────────
pdf.step_badge(2, 'Start the Backend')
pdf.body('Open Terminal 1 and run:')
pdf.code_block([
    'cd C:/Users/Admin/Spend-tracker/backend',
    'node server.js',
])
pdf.body('You should see:')
pdf.code_block([
    'info: Server running in development mode on port 5000',
    'info: MongoDB connected: localhost',
])
pdf.info_box('Leave Terminal 1 open. Do not close it.', (254, 243, 199), (120, 53, 15))

# ── Step 3 ────────────────────────────────────────────────────────────────────
pdf.step_badge(3, 'Start the Frontend')
pdf.body('Open Terminal 2 and run:')
pdf.code_block([
    'cd C:/Users/Admin/Spend-tracker/frontend',
    'npm start',
])
pdf.body('You should see:')
pdf.code_block([
    'Compiled successfully!',
    'Local:  http://localhost:3000',
])
pdf.info_box('Leave Terminal 2 open. The browser will open automatically.', (254, 243, 199), (120, 53, 15))

# ── Step 4 ────────────────────────────────────────────────────────────────────
pdf.step_badge(4, 'Login to the App')
pdf.body('Open your browser and go to: http://localhost:3000/login')
pdf.ln(1)
pdf.table(
    ['Field', 'Value'],
    [
        ['Email',    'test@example.com'],
        ['Password', 'password123'],
    ],
    [50, 132]
)

# ── Step 5 ────────────────────────────────────────────────────────────────────
pdf.step_badge(5, 'Add Anthropic API Key (for AI Features)')
pdf.body('Open the file below in any text editor:')
pdf.code_block(['C:/Users/Admin/Spend-tracker/backend/.env'])
pdf.body('Find this line and replace with your real key:')
pdf.code_block(['ANTHROPIC_API_KEY=sk-ant-your-key-here'])
pdf.body('Get your API key from: https://console.anthropic.com')
pdf.body('After saving the .env file, restart Terminal 1 (press Ctrl+C then run node server.js again).')

# ── Daily Startup Checklist ───────────────────────────────────────────────────
pdf.section_title('Every Time Startup Checklist')
pdf.checklist([
    '1.  Start MongoDB           ->  services.msc  OR  docker start expense_mongo_local',
    '2.  Terminal 1  (backend)   ->  cd backend    ->  node server.js',
    '3.  Terminal 2  (frontend)  ->  cd frontend   ->  npm start',
    '4.  Open browser            ->  http://localhost:3000',
])

# ── Troubleshooting ───────────────────────────────────────────────────────────
pdf.section_title('Troubleshooting')
pdf.table(
    ['Problem', 'Fix'],
    [
        ['MongoDB connection failed',   'Start MongoDB service or Docker container (Step 1)'],
        ['Port 5000 already in use',    'Run:  npx kill-port 5000  then restart backend'],
        ['Port 3000 already in use',    'Run:  npx kill-port 3000  then restart frontend'],
        ['Cannot find module error',    'Run  npm install  inside backend/ or frontend/'],
        ['AI features not working',     'Add real ANTHROPIC_API_KEY in backend/.env'],
        ['Page shows blank / errors',   'Press F12 -> Console tab to see error details'],
        ['Charts show wrong currency',  'Go to Profile -> change currency -> Save'],
    ],
    [80, 102]
)

# ── Project Structure ─────────────────────────────────────────────────────────
pdf.section_title('Project Folder Structure')
pdf.code_block([
    'Spend-tracker/',
    '  backend/',
    '    controllers/    ->  authController, expenseController, aiController ...',
    '    middleware/     ->  auth.js, errorHandler.js, upload.js',
    '    models/         ->  User.js, Expense.js, Statement.js',
    '    routes/         ->  authRoutes, expenseRoutes, statementRoutes ...',
    '    services/       ->  aiService.js, statementParser.js',
    '    utils/          ->  logger.js, ApiError.js, ApiResponse.js',
    '    server.js       ->  Express entry point',
    '    .env            ->  Secrets (never commit this file)',
    '  frontend/',
    '    src/',
    '      pages/        ->  Dashboard, Expenses, Budget, Statements, AI ...',
    '      components/   ->  Layout, Sidebar, Header, UI components',
    '      context/      ->  AuthContext.jsx',
    '      services/     ->  api.js (all Axios calls)',
    '  docker-compose.yml',
    '  .github/workflows/ci-cd.yml',
])

# ── App Pages ─────────────────────────────────────────────────────────────────
pdf.section_title('App Pages & Features')
pdf.table(
    ['Page', 'URL', 'Description'],
    [
        ['Dashboard',    '/dashboard',    'Charts, stat cards, budget progress, trend graph'],
        ['Expenses',     '/expenses',     'Add/edit/delete expenses, AI auto-categorize'],
        ['Budget',       '/budget',       'Set monthly limits, category budgets with alerts'],
        ['Statements',   '/statements',   'Upload bank PDF/CSV, AI parses & imports expenses'],
        ['AI Insights',  '/ai-insights',  'Spending analysis, savings tips, next-month prediction'],
        ['Profile',      '/profile',      'Update name, currency, change password'],
    ],
    [35, 32, 115]
)

# ── Save ──────────────────────────────────────────────────────────────────────
out = 'C:/Users/Admin/Spend-tracker/Smart_Expense_Tracker_Setup_Guide.pdf'
pdf.output(out)
print(f'PDF saved: {out}')

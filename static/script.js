// ── Dual-Line Chart ───────────────────────────────────────────────
const ctx = document.getElementById('myChart').getContext('2d');
const chart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: [],
        datasets: [
            {
                label: 'MQ135 – CO₂/Ammonia',
                data: [],
                borderColor: '#38bdf8',
                backgroundColor: 'rgba(56,189,248,0.08)',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 3,
                fill: false
            },
            {
                label: 'MQ4 – Methane',
                data: [],
                borderColor: '#f97316',
                backgroundColor: 'rgba(249,115,22,0.08)',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 3,
                fill: false
            }
        ]
    },
    options: {
        responsive: true,
        animation: { duration: 300 },
        plugins: {
            legend: { labels: { color: '#cbd5e1', font: { size: 12 } } }
        },
        scales: {
            x: { ticks: { color: '#94a3b8', maxTicksLimit: 10 }, grid: { color: '#1e3a5f' } },
            y: { ticks: { color: '#94a3b8' }, grid: { color: '#1e3a5f' } }
        }
    }
});

// ── Helpers ───────────────────────────────────────────────────────
function display(val, decimals = 0) {
    if (val === null || val === undefined) return '–';
    return typeof val === 'number' ? val.toFixed(decimals) : val;
}

function setDot(dotId, color) {
    document.getElementById(dotId).style.background = color;
}

function updateColorBox(r, g, b) {
    const box = document.getElementById('color_box');
    // r/g/b can be 0 (valid) — only skip if null/undefined
    if (r != null && g != null && b != null) {
        box.style.background = `rgb(${r},${g},${b})`;
    } else {
        box.style.background = '#475569';
    }
}

// ── Keep-alive ping every 25s so Render stays awake ──────────────
setInterval(() => {
    fetch('/ping').catch(() => {});
}, 25000);

// ── Main dashboard refresh ────────────────────────────────────────
async function refreshDashboard() {
    try {
        const res = await fetch('/get_data');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        // Server is reachable
        setDot('status_dot', '#22c55e');
        document.getElementById('status_text').innerText = '🟢 Server Online';

        // ESP32 status — mq135 is null only before first POST arrives
        const espConnected = data.mq135 !== null && data.mq135 !== undefined;
        setDot('esp_dot', espConnected ? '#22c55e' : '#f59e0b');
        document.getElementById('esp_text').innerText = espConnected
            ? '🟢 ESP32 Sending Data'
            : '🟡 Waiting for ESP32...';

        // Update stat values
        document.getElementById('m135_val').innerText = display(data.mq135);
        document.getElementById('m4_val').innerText   = display(data.mq4);
        document.getElementById('temp_val').innerText = display(data.temp, 1);
        document.getElementById('hum_val').innerText  = display(data.hum, 1);
        document.getElementById('r_val').innerText    = display(data.r);
        document.getElementById('g_val').innerText    = display(data.g);
        document.getElementById('b_val').innerText    = display(data.b);
        document.getElementById('ai_text').innerText  = data.ai_analysis;

        updateColorBox(data.r, data.g, data.b);

        // Push to chart (only when we have real data)
        if (espConnected) {
            const time = new Date().toLocaleTimeString();
            chart.data.labels.push(time);
            chart.data.datasets[0].data.push(data.mq135);
            chart.data.datasets[1].data.push(data.mq4);
            if (chart.data.labels.length > 20) {
                chart.data.labels.shift();
                chart.data.datasets[0].data.shift();
                chart.data.datasets[1].data.shift();
            }
            chart.update();
        }

    } catch (err) {
        setDot('status_dot', '#ef4444');
        document.getElementById('status_text').innerText = '🔴 Server Offline / Sleeping';
        console.error("Refresh error:", err);
    }
}

// ── AI Analysis ───────────────────────────────────────────────────
async function triggerAnalysis() {
    const el = document.getElementById('ai_text');
    el.innerText = "⏳ Analysing with Step 3.5 Flash…";
    try {
        const res    = await fetch('/analyze', { method: 'POST' });
        const result = await res.json();
        el.innerText = result.ai_analysis;
    } catch (err) {
        el.innerText = "❌ Could not reach the AI endpoint.";
    }
}

// ── Start: run immediately then every 5s ─────────────────────────
refreshDashboard();
setInterval(refreshDashboard, 5000);
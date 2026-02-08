const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const path = require('path');

console.log('╔══════════════════════════════════════════╗');
console.log('║   WHATSAPP COMPLAINT SERVICE BOT        ║');
console.log('╚══════════════════════════════════════════╝\n');

// KONFIGURASI
const ADMIN_NUMBER = '6282317345176'; // Ganti dengan nomor WA kamu
const MAX_COMPLAINTS_PER_DAY = 2;
const REPLY_DELAY_MIN = 5;
const REPLY_DELAY_MAX = 10;

// FUNGSI DELAY
const delay = (minSeconds = REPLY_DELAY_MIN, maxSeconds = REPLY_DELAY_MAX) => {
    const seconds = Math.floor(Math.random() * (maxSeconds - minSeconds + 1)) + minSeconds;
    return new Promise(resolve => setTimeout(resolve, seconds * 1000));
};

// INFORMASI BISNIS
const SERVICE_INFO = {
    'nama_bisnis': 'DIGITAL SERVICE CENTER',
    'jam_operasional': '08:00 - 22:00 WIB (Setiap Hari)',
    'alamat': 'Jl. Digital No. 123, Jakarta',
    'kontak': '021-12345678'
};

// DAFTAR HARGA
const PRICE_LIST = {
    'jasa': {
        '1': { name: 'Desain Logo', price: 50000, description: 'Custom logo dengan 3 revisi' },
        '2': { name: 'Website Landing Page', price: 750000, description: 'Website company profile responsive' },
        '3': { name: 'Admin Sosmed 1 Bulan', price: 300000, description: 'Manage Instagram & Facebook' },
        '4': { name: 'Edit Video 1 Menit', price: 150000, description: 'Editing video dengan efek' },
        '5': { name: 'Digital Marketing', price: 1000000, description: 'Campaign iklan 1 bulan' }
    },
    'produk_digital': {
        '6': { name: 'Canva Pro 1 Bulan', price: 20000, description: 'Akses premium Canva' },
        '7': { name: 'Spotify Premium 3 Bulan', price: 55000, description: 'Akun sharing premium' },
        '8': { name: 'Netflix 1 Bulan', price: 35000, description: 'Akun UHD 4 screen' },
        '9': { name: 'Microsoft 365 6 Bulan', price: 120000, description: 'Word, Excel, PPT + 1TB' },
        '10': { name: 'Capcut Pro 1 Tahun', price: 85000, description: 'Akses fitur premium' }
    }
};

// SNK
const SNK_CONTENT = `📜 *SYARAT & KETENTUAN*

✅ *GARANSI:*
1. Garansi jasa 7 hari setelah delivery
2. Garansi produk digital 3 hari

💳 *PEMBAYARAN:*
1. DP 50% untuk jasa desain
2. Pembayaran full sebelum pekerjaan dimulai

📦 *PROSES:*
1. Jasa desain: 3-7 hari kerja
2. Produk digital: 1-24 jam

🚫 *KETENTUAN:*
1. Tidak ada refund setelah produk dikirim
2. Maksimal 2 komplain per 24 jam

📱 *BOT:*
1. Respon 5-10 detik
2. User diblokir jika spam
3. Admin bisa buka blokir

Dengan menggunakan layanan kami, Anda menyetujui syarat di atas. ✅`;

// FILE DATABASE
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const COMPLAINTS_FILE = path.join(DATA_DIR, 'complaints.json');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.json');
const BLOCKED_FILE = path.join(DATA_DIR, 'blocked.json');

// Buat folder data
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Inisialisasi file
const initFile = (file) => {
    if (!fs.existsSync(file)) {
        fs.writeFileSync(file, '{}');
    }
};

initFile(USERS_FILE);
initFile(COMPLAINTS_FILE);
initFile(FEEDBACK_FILE);
initFile(BLOCKED_FILE);

// Load JSON
const loadJSON = (file) => {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
        return {};
    }
};

// Save JSON
const saveJSON = (file, data) => {
    try {
        fs.writeFileSync(file, JSON.stringify(data, null, 2));
        return true;
    } catch (e) {
        console.error(`Error saving ${file}:`, e.message);
        return false;
    }
};

// Helper functions
const isAdmin = (from) => {
    const cleanFrom = from.replace('@c.us', '').replace('@s.whatsapp.net', '');
    return cleanFrom === ADMIN_NUMBER;
};

const generateId = (prefix) => {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `${prefix}${year}${month}${day}${random}`;
};

const isUserBlocked = (userId, blockedList) => {
    return blockedList[userId] && blockedList[userId].isBlocked;
};

const canSubmitComplaint = (userId, complaints) => {
    const today = new Date().toISOString().split('T')[0];
    const userComplaints = Object.values(complaints).filter(c => 
        c.userId === userId && c.createdAt.startsWith(today)
    );
    return userComplaints.length < MAX_COMPLAINTS_PER_DAY;
};

// FORMAT PESAN KOMPLAIN (1 PESAN)
const formatComplaintMessage = (data) => {
    return `📝 *FORMAT KOMPLAIN* 📝

👤 *NAMA:* ${data.nama}
📱 *NO HP:* ${data.nomor_hp}
📄 *ALASAN KOMPLAIN:*
${data.alasan}

🖼️ *BUKTI:* ${data.hasMedia ? '✅ Tersedia' : '❌ Tidak ada'}`;
};

// FORMAT PESAN FEEDBACK (1 PESAN)
const formatFeedbackMessage = (data) => {
    return `💌 *FORMAT KESAN & PESAN* 💌

👤 *NAMA:* ${data.nama}
📱 *NO HP:* ${data.nomor_hp}
💬 *PESAN & KRITIK:*
${data.pesan}`;
};

// INISIALISASI BOT
const client = new Client({
    authStrategy: new LocalAuth({ clientId: "complaint-bot" }),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

// EVENT HANDLERS
client.on('qr', qr => {
    console.clear();
    console.log('══════════════════════════════════════════');
    console.log('               QR CODE                    ');
    console.log('══════════════════════════════════════════\n');
    qrcode.generate(qr, { small: true });
    console.log('\nScan dengan WhatsApp Mobile');
    console.log('══════════════════════════════════════════\n');
});

client.on('ready', () => {
    console.clear();
    console.log('══════════════════════════════════════════');
    console.log('     BOT SIAP & ONLINE!      ');
    console.log('══════════════════════════════════════════\n');
    console.log(`🏢 ${SERVICE_INFO.nama_bisnis}`);
    console.log(`📞 Admin: ${ADMIN_NUMBER}`);
    console.log(`🕒 ${new Date().toLocaleString()}`);
    console.log('\n══════════════════════════════════════════\n');
});

// MAIN MESSAGE HANDLER
client.on('message', async (msg) => {
    try {
        if (msg.fromMe) return;
        
        const from = msg.from;
        const text = (msg.body || '').trim();
        const textLower = text.toLowerCase();
        
        console.log(`📨 From: ${from}, Message: ${text.substring(0, 50)}`);
        
        // Load data
        const users = loadJSON(USERS_FILE);
        const complaints = loadJSON(COMPLAINTS_FILE);
        const feedbacks = loadJSON(FEEDBACK_FILE);
        const blocked = loadJSON(BLOCKED_FILE);
        
        // Cek blokir
        if (isUserBlocked(from, blocked) && !isAdmin(from)) {
            await msg.reply(`🚫 Anda diblokir. Hubungi admin: https://wa.me/${ADMIN_NUMBER}`);
            return;
        }
        
        // Get chat
        const chat = await msg.getChat();
        
        // Typing indicator
        const showTyping = async () => {
            try {
                await chat.sendStateTyping();
                await new Promise(resolve => setTimeout(resolve, 1000));
                await chat.clearState();
            } catch (e) {}
        };
        
        // Reply dengan delay
        const reply = async (message) => {
            await showTyping();
            await delay(REPLY_DELAY_MIN, REPLY_DELAY_MAX);
            return await msg.reply(message);
        };
        
        // ================= ADMIN COMMANDS =================
        if (isAdmin(from)) {
            // !unblock
            if (textLower.startsWith('!unblock')) {
                const phone = text.split(' ')[1];
                if (phone) {
                    const userKey = phone.includes('@') ? phone : phone + '@c.us';
                    if (blocked[userKey]) {
                        blocked[userKey].isBlocked = false;
                        blocked[userKey].unblockedAt = new Date().toISOString();
                        saveJSON(BLOCKED_FILE, blocked);
                        await reply(`✅ User ${phone} dibuka blokirnya`);
                    } else {
                        await reply(`❌ User ${phone} tidak diblokir`);
                    }
                }
                return;
            }
            
            // !list
            if (textLower === '!list') {
                const allComplaints = Object.values(complaints);
                if (allComplaints.length === 0) {
                    await reply('📭 Belum ada komplain');
                    return;
                }
                
                let response = `📊 *DAFTAR KOMPLAIN*\n\n`;
                allComplaints.slice(0, 10).forEach((comp, idx) => {
                    response += `${idx + 1}. ${comp.id}\n`;
                    response += `   👤 ${comp.nama} (${comp.nomor_hp})\n`;
                    response += `   📝 ${comp.alasan.substring(0, 30)}...\n`;
                    response += `   📊 ${comp.status}\n\n`;
                });
                
                await reply(response);
                return;
            }
            
            // !reply
            if (textLower.startsWith('!reply')) {
                const parts = text.split(' ');
                if (parts.length >= 3) {
                    const compId = parts[1];
                    const message = parts.slice(2).join(' ');
                    
                    if (complaints[compId]) {
                        complaints[compId].status = 'DIPROSES';
                        complaints[compId].replies = complaints[compId].replies || [];
                        complaints[compId].replies.push({
                            from: 'admin',
                            message: message,
                            timestamp: new Date().toISOString()
                        });
                        saveJSON(COMPLAINTS_FILE, complaints);
                        
                        // Kirim ke user
                        try {
                            await client.sendMessage(
                                complaints[compId].userId,
`📨 *BALASAN ADMIN*

ID: ${compId}
Pesan: ${message}

Status: DIPROSES`
                            );
                        } catch (e) {}
                        
                        await reply(`✅ Balasan terkirim ke ${complaints[compId].nama}`);
                    } else {
                        await reply(`❌ Komplain ${compId} tidak ditemukan`);
                    }
                }
                return;
            }
            
            // !admin menu
            if (textLower === '!admin') {
                await reply(`👨‍💼 *MENU ADMIN*\n\n!list - Lihat komplain\n!reply <id> <pesan> - Balas\n!unblock <nomor> - Buka blokir\n!stats - Statistik\n!feedback - Lihat feedback`);
                return;
            }
            
            // !stats
            if (textLower === '!stats') {
                const allComplaints = Object.values(complaints);
                const allFeedback = Object.values(feedbacks);
                
                await reply(
`📈 *STATISTIK*

📊 Komplain: ${allComplaints.length}
💌 Feedback: ${allFeedback.length}
👥 Users: ${Object.keys(users).length}
🚫 Blocked: ${Object.values(blocked).filter(b => b.isBlocked).length}`
                );
                return;
            }
            
            // !feedback
            if (textLower === '!feedback') {
                const allFeedback = Object.values(feedbacks);
                if (allFeedback.length === 0) {
                    await reply('📭 Belum ada feedback');
                    return;
                }
                
                let response = `💌 *DAFTAR FEEDBACK*\n\n`;
                allFeedback.slice(0, 10).forEach((fb, idx) => {
                    response += `${idx + 1}. ${fb.id}\n`;
                    response += `   👤 ${fb.nama} (${fb.nomor_hp})\n`;
                    response += `   💬 "${fb.pesan.substring(0, 30)}..."\n\n`;
                });
                
                await reply(response);
                return;
            }
        }
        
        // ================= USER FLOW =================
        
        // Inisialisasi user
        if (!users[from]) {
            users[from] = {
                name: 'Pelanggan',
                phone: from,
                joined: new Date().toISOString(),
                stage: null,
                formData: {}
            };
            saveJSON(USERS_FILE, users);
        }
        
        const user = users[from];
        user.lastActive = new Date().toISOString();
        
        // Menu utama
        if (textLower === 'menu' || text === '0' || textLower === 'hai' || textLower === 'halo') {
            user.stage = null;
            user.formData = {};
            saveJSON(USERS_FILE, users);
            
            await reply(
`👋 *SELAMAT DATANG DI ${SERVICE_INFO.nama_bisnis}*

🕒 ${SERVICE_INFO.jam_operasional}
📍 ${SERVICE_INFO.alamat}

📋 *MENU:*
1️⃣ LIST HARGA
2️⃣ SNK
3️⃣ KOMPLAIN
4️⃣ KESAN PESAN
5️⃣ HUBUNGI ADMIN

🔧 *PERINTAH:*
• status - Cek status
• batal - Batalkan proses
• menu - Kembali

📌 *KETIK ANGKA 1-5*`
            );
            return;
        }
        
        // Menu 1: Harga
        if (text === '1' || textLower === 'harga') {
            let message = `💰 *DAFTAR HARGA*\n\n`;
            
            message += `🎨 *JASA:*\n`;
            Object.values(PRICE_LIST.jasa).forEach(item => {
                message += `• ${item.name}: Rp${item.price.toLocaleString()}\n`;
                message += `  ${item.description}\n\n`;
            });
            
            message += `🛍️ *PRODUK DIGITAL:*\n`;
            Object.values(PRICE_LIST.produk_digital).forEach(item => {
                message += `• ${item.name}: Rp${item.price.toLocaleString()}\n`;
                message += `  ${item.description}\n\n`;
            });
            
            await reply(message);
            return;
        }
        
        // Menu 2: SNK
        if (text === '2' || textLower === 'snk') {
            await reply(SNK_CONTENT);
            return;
        }
        
        // Menu 3: Komplain (FORM DALAM 1 PESAN)
        if (text === '3' || textLower === 'komplain') {
            // Cek limit
            if (!canSubmitComplaint(from, complaints)) {
                await reply(`⚠️ *LIMIT KOMPLAIN*\n\nAnda sudah komplain ${MAX_COMPLAINTS_PER_DAY}x hari ini. Hubungi admin: https://wa.me/${ADMIN_NUMBER}`);
                return;
            }
            
            user.stage = 'complaint_form';
            user.formData = {};
            saveJSON(USERS_FILE, users);
            
            await reply(
`📝 *FORM KOMPLAIN (DALAM 1 PESAN)*

Silakan kirim data komplain Anda dengan format berikut:

*FORMAT:*
NAMA: [nama lengkap Anda]
HP: [nomor WhatsApp]
ALASAN: [jelaskan keluhan Anda]

*CONTOH:*
NAMA: Budi Santoso
HP: 081234567890
ALASAN: Produk Canva Pro tidak bisa diakses sejak 2 hari yang lalu. Sudah coba reset password tetap tidak bisa. Mohon bantuannya.

📌 *PENTING:*
1. Kirim dalam 1 pesan
2. Gunakan format persis seperti contoh
3. Minimal 20 karakter untuk alasan

Silakan kirim komplain Anda sekarang!`
            );
            return;
        }
        
        // Menu 4: Feedback (FORM DALAM 1 PESAN)
        if (text === '4' || textLower === 'feedback' || textLower === 'ulasan') {
            user.stage = 'feedback_form';
            user.formData = {};
            saveJSON(USERS_FILE, users);
            
            await reply(
`💌 *FORM KESAN & PESAN (DALAM 1 PESAN)*

Silakan kirim kesan dan pesan Anda dengan format berikut:

*FORMAT:*
NAMA: [nama lengkap Anda]
HP: [nomor WhatsApp]
PESAN: [tuliskan kesan, kritik, atau saran Anda]

*CONTOH:*
NAMA: Budi Santoso
HP: 081234567890
PESAN: Pelayanan sangat memuaskan, respon cepat. Saran: tambahkan metode pembayaran e-wallet. Semoga sukses selalu!

📌 *PENTING:*
1. Kirim dalam 1 pesan
2. Gunakan format persis seperti contoh
3. Minimal 10 karakter untuk pesan

Silakan kirim sekarang!`
            );
            return;
        }
        
        // Menu 5: Admin
        if (text === '5' || textLower === 'admin') {
            await reply(
`👨‍💼 *HUBUNGI ADMIN*

📱 WhatsApp: https://wa.me/${ADMIN_NUMBER}
☎️ Telepon: ${ADMIN_NUMBER}
📍 ${SERVICE_INFO.alamat}
🕒 ${SERVICE_INFO.jam_operasional}

Klik link di atas untuk chat langsung!`
            );
            return;
        }
        
        // Status
        if (textLower === 'status') {
            const userComplaints = Object.values(complaints).filter(c => c.userId === from);
            
            if (userComplaints.length === 0) {
                await reply('📭 Anda belum pernah komplain');
                return;
            }
            
            let message = `📊 *STATUS KOMPLAIN*\n\n`;
            userComplaints.slice(0, 3).forEach((comp, idx) => {
                message += `${idx + 1}. ${comp.id}\n`;
                message += `   📅 ${new Date(comp.createdAt).toLocaleDateString('id-ID')}\n`;
                message += `   📊 ${comp.status}\n\n`;
            });
            
            await reply(message);
            return;
        }
        
        // Batal
        if (textLower === 'batal') {
            if (user.stage) {
                user.stage = null;
                user.formData = {};
                saveJSON(USERS_FILE, users);
                await reply('❌ Proses dibatalkan. Ketik *menu*');
            }
            return;
        }
        
        // ================= FORM PROCESSING =================
        
        // PROSES KOMPLAIN (FORM 1 PESAN)
        if (user.stage === 'complaint_form') {
            // Cek apakah format sesuai
            const lines = text.split('\n').map(line => line.trim());
            
            let nama = '';
            let nomor_hp = '';
            let alasan = '';
            
            // Parse format
            lines.forEach(line => {
                if (line.toLowerCase().startsWith('nama:')) {
                    nama = line.substring(5).trim();
                } else if (line.toLowerCase().startsWith('hp:')) {
                    nomor_hp = line.substring(3).replace(/\D/g, '').trim();
                } else if (line.toLowerCase().startsWith('alasan:')) {
                    alasan = line.substring(7).trim();
                }
            });
            
            // Validasi
            if (!nama || !nomor_hp || !alasan) {
                await reply(
`❌ *FORMAT SALAH!*

Format harus seperti:
NAMA: Budi Santoso
HP: 081234567890
ALASAN: Isi keluhan Anda

📌 Pastikan:
1. Gunakan format NAMA:, HP:, ALASAN:
2. Setiap bagian di baris baru
3. Minimal 20 karakter untuk alasan

Coba kirim ulang dengan format yang benar!`
                );
                return;
            }
            
            if (nomor_hp.length < 10) {
                await reply('❌ Nomor HP tidak valid. Minimal 10 digit');
                return;
            }
            
            if (alasan.length < 20) {
                await reply('❌ Alasan komplain terlalu singkat. Minimal 20 karakter');
                return;
            }
            
            // Cek apakah ada media
            let hasMedia = false;
            if (msg.hasMedia) {
                hasMedia = true;
            }
            
            // Tanya konfirmasi sebelum kirim
            user.formData = { nama, nomor_hp, alasan, hasMedia };
            user.stage = 'complaint_confirm';
            saveJSON(USERS_FILE, users);
            
            await reply(
`✅ *FORMAT BENAR!*

📋 *DATA YANG AKAN DIKIRIM:*
${formatComplaintMessage({ nama, nomor_hp, alasan, hasMedia })}

🖼️ *BUKTI:* ${hasMedia ? '✅ Ada screenshot' : '❌ Tidak ada'}

❓ Apakah data sudah benar?
Ketik *ya* untuk kirim, atau *tidak* untuk ulang.`
            );
            return;
        }
        
        // KONFIRMASI KOMPLAIN
        if (user.stage === 'complaint_confirm') {
            if (textLower === 'ya' || textLower === 'yes' || text === 'y') {
                const { nama, nomor_hp, alasan, hasMedia } = user.formData;
                const compId = generateId('CMP');
                
                const complaintData = {
                    id: compId,
                    userId: from,
                    nama: nama,
                    nomor_hp: nomor_hp,
                    alasan: alasan,
                    status: 'MENUNGGU',
                    createdAt: new Date().toISOString(),
                    hasMedia: hasMedia
                };
                
                // Simpan komplain
                complaints[compId] = complaintData;
                saveJSON(COMPLAINTS_FILE, complaints);
                
                // Reset user
                user.stage = null;
                user.formData = {};
                saveJSON(USERS_FILE, users);
                
                // Konfirmasi ke user
                await reply(
`✅ *KOMPLAIN TERKIRIM!*

🆔 ID: *${compId}*
📅 Tanggal: ${new Date().toLocaleString('id-ID')}
📊 Status: MENUNGGU

⏰ Admin akan membalas dalam 1x24 jam.
Anda akan dapat notifikasi via WA.

Ketik *status* untuk cek status
Ketik *menu* untuk kembali ke menu`
                );
                
                // Kirim ke admin (1 FORMAT PESAN)
                try {
                    const adminMsg = 
`📨 *KOMPLAIN BARU* 📨

🆔 ID: ${compId}
⏰ Waktu: ${new Date().toLocaleString('id-ID')}

${formatComplaintMessage({ nama, nomor_hp, alasan, hasMedia })}

📊 Status: MENUNGGU

💬 *BALAS DENGAN:*
!reply ${compId} <pesan_balasan>`;
                    
                    await client.sendMessage(ADMIN_NUMBER + '@c.us', adminMsg);
                } catch (e) {
                    console.error('Gagal kirim ke admin:', e);
                }
                
            } else if (textLower === 'tidak' || textLower === 'no' || text === 'n') {
                user.stage = 'complaint_form';
                user.formData = {};
                saveJSON(USERS_FILE, users);
                
                await reply(
`🔄 *ULANGI PENGISIAN*

Silakan kirim ulang komplain Anda dengan format:

*FORMAT:*
NAMA: [nama lengkap]
HP: [nomor WhatsApp]
ALASAN: [jelaskan keluhan]

*CONTOH:*
NAMA: Budi Santoso
HP: 081234567890
ALASAN: Produk tidak bisa diakses...`
                );
            } else {
                await reply('❓ Ketik *ya* untuk kirim, atau *tidak* untuk ulang.');
            }
            return;
        }
        
        // PROSES FEEDBACK (FORM 1 PESAN)
        if (user.stage === 'feedback_form') {
            // Parse format feedback
            const lines = text.split('\n').map(line => line.trim());
            
            let nama = '';
            let nomor_hp = '';
            let pesan = '';
            
            lines.forEach(line => {
                if (line.toLowerCase().startsWith('nama:')) {
                    nama = line.substring(5).trim();
                } else if (line.toLowerCase().startsWith('hp:')) {
                    nomor_hp = line.substring(3).replace(/\D/g, '').trim();
                } else if (line.toLowerCase().startsWith('pesan:')) {
                    pesan = line.substring(6).trim();
                }
            });
            
            // Validasi
            if (!nama || !nomor_hp || !pesan) {
                await reply(
`❌ *FORMAT SALAH!*

Format harus seperti:
NAMA: Budi Santoso
HP: 081234567890
PESAN: Isi kesan & pesan Anda

📌 Pastikan:
1. Gunakan format NAMA:, HP:, PESAN:
2. Setiap bagian di baris baru
3. Minimal 10 karakter untuk pesan

Coba kirim ulang dengan format yang benar!`
                );
                return;
            }
            
            if (nomor_hp.length < 10) {
                await reply('❌ Nomor HP tidak valid. Minimal 10 digit');
                return;
            }
            
            if (pesan.length < 10) {
                await reply('❌ Pesan terlalu singkat. Minimal 10 karakter');
                return;
            }
            
            // Tanya konfirmasi
            user.formData = { nama, nomor_hp, pesan };
            user.stage = 'feedback_confirm';
            saveJSON(USERS_FILE, users);
            
            await reply(
`✅ *FORMAT BENAR!*

📋 *DATA YANG AKAN DIKIRIM:*
${formatFeedbackMessage({ nama, nomor_hp, pesan })}

❓ Apakah data sudah benar?
Ketik *ya* untuk kirim, atau *tidak* untuk ulang.`
            );
            return;
        }
        
        // KONFIRMASI FEEDBACK
        if (user.stage === 'feedback_confirm') {
            if (textLower === 'ya' || textLower === 'yes' || text === 'y') {
                const { nama, nomor_hp, pesan } = user.formData;
                const fbId = generateId('FDB');
                
                const feedbackData = {
                    id: fbId,
                    userId: from,
                    nama: nama,
                    nomor_hp: nomor_hp,
                    pesan: pesan,
                    createdAt: new Date().toISOString()
                };
                
                // Simpan feedback
                feedbacks[fbId] = feedbackData;
                saveJSON(FEEDBACK_FILE, feedbacks);
                
                // Reset user
                user.stage = null;
                user.formData = {};
                saveJSON(USERS_FILE, users);
                
                // Konfirmasi ke user
                await reply(
`💌 *TERIMA KASIH!*

🆔 ID: ${fbId}
📅 Tanggal: ${new Date().toLocaleString('id-ID')}

🌟 *Pesan Anda:*
"${pesan.substring(0, 50)}..."

Kami sangat menghargai masukan Anda! 🙏

Ketik *menu* untuk kembali`
                );
                
                // Kirim ke admin (1 FORMAT PESAN)
                try {
                    const adminMsg = 
`💌 *FEEDBACK BARU* 💌

🆔 ID: ${fbId}
⏰ Waktu: ${new Date().toLocaleString('id-ID')}

${formatFeedbackMessage({ nama, nomor_hp, pesan })}`;
                    
                    await client.sendMessage(ADMIN_NUMBER + '@c.us', adminMsg);
                } catch (e) {
                    console.error('Gagal kirim ke admin:', e);
                }
                
            } else if (textLower === 'tidak' || textLower === 'no' || text === 'n') {
                user.stage = 'feedback_form';
                user.formData = {};
                saveJSON(USERS_FILE, users);
                
                await reply(
`🔄 *ULANGI PENGISIAN*

Silakan kirim ulang feedback Anda dengan format:

*FORMAT:*
NAMA: [nama lengkap]
HP: [nomor WhatsApp]
PESAN: [tuliskan kesan & pesan]`
                );
            } else {
                await reply('❓ Ketik *ya* untuk kirim, atau *tidak* untuk ulang.');
            }
            return;
        }
        
        // Pesan tidak dikenali
        if (text.trim() !== '') {
            await reply(
`🤖 Perintah tidak dikenal.

📋 Ketik *menu* untuk pilihan:
1 - List Harga
2 - SNK
3 - Komplain (dalam 1 pesan)
4 - Kesan Pesan (dalam 1 pesan)
5 - Hubungi Admin`
            );
        }
        
    } catch (error) {
        console.error('❌ Error:', error);
        try {
            await msg.reply('❌ Terjadi kesalahan. Ketik *menu* untuk mulai.');
        } catch (e) {}
    }
});

// START BOT
console.log('🔄 Memulai bot...');
console.log('⚠️ Scan QR code dengan WhatsApp Mobile\n');
client.initialize();
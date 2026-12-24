<script setup>
import { ref, computed, onMounted } from 'vue';
import api from '@/api/client';
import { useLocaleStore } from '@/stores/locale';

const locale = useLocaleStore();
const feePercent = ref(5);
const adminTerms = ref('');

onMounted(async () => {
  try {
    const { data } = await api.get('/settings/public');
    feePercent.value = Math.round(Number(data.data.fee_rate ?? 0.05) * 100);
    adminTerms.value = data.data.terms_of_service || '';
  } catch {
    adminTerms.value = '';
  }
});

const artistPercent = computed(() => 100 - feePercent.value);

const sections = computed(() => {
  if (locale.lang === 'en') {
    return [
      {
        id: 'roles',
        title: '1. Terms for Buyers & Artists',
        items: [
          'Buyers must review license type (Personal vs. Commercial), artwork description, and total price before checkout.',
          'Artists must upload only original works they hold full copyright to. Plagiarism, stolen art, or illegal content results in immediate suspension.',
          'All deliveries are high-resolution digital files (PNG / JPG) downloaded securely on-platform; no physical shipping is involved.',
        ],
      },
      {
        id: 'licenses',
        title: '2. Personal vs. Commercial License & Restrictions',
        items: [
          'Personal License: Permitted for personal display, avatars, wallpapers, or private non-monetized gifts only.',
          'Commercial License: Required for streaming monetization, YouTube/TikTok branding, merchandise, book covers, or revenue-generating projects.',
          'Strictly Prohibited (Resale / Redistribution): Buyers may NOT resell, redistribute, sublicense, claim authorship, or share source files publicly.',
          'No AI Training Policy: Uploading or scraping E-gallery artists’ works to train generative AI datasets or style LoRAs without explicit written consent is strictly forbidden.',
        ],
      },
      {
        id: 'commission-rules',
        title: '3. Commission Delivery Timeline & Revision Policy',
        items: [
          'Turnaround Time: Typically 4–14 days depending on artwork detail and the artist’s current queue (listed clearly on each artist card).',
          'Revisions: Includes 2–3 reasonable adjustment rounds during the Draft Review stage (pose/proportions/colors) before final rendering. Major changes afterward may incur an extra fee agreed by both sides.',
        ],
      },
      {
        id: 'refunds',
        title: '4. Refund Policy, Non-Delivery & Dispute Resolution',
        items: [
          'Refund Policy: Buyers are eligible for a full refund if a payment was duplicated, an item became unavailable before delivery, or a commission could not begin.',
          'Artist Non-Delivery: If an artist fails to deliver past the agreed deadline without prior communication, the buyer may submit a dispute to receive a full refund.',
          'Dispute Process: Click "Report Dispute" in the Commission Tracker with a clear reason and evidence. Administrators inspect drafts, slips, and timelines and issue a binding resolution.',
        ],
      },
      {
        id: 'privacy',
        title: '5. Privacy & Customer Reference Files',
        items: [
          'Reference File Handling: Images uploaded by customers as commission briefs are used strictly by the assigned artist to complete the order and are never sold or published publicly without permission.',
          'Personal Data Protection: Emails, order slips, and payout details are used exclusively for order fulfillment, slip verification, and accounting security.',
        ],
      },
      {
        id: 'contact',
        title: '6. Administrator Contact Channels',
        items: [
          'Admin Support Email: bbom0903@gmail.com (for payment slip issues, copyright reports, or commission disputes).',
          'PromptPay / Official Verification Account: 082-324-7377 (Kasikornbank Acc: 201366237 — Mr. Supakorn Supala).',
        ],
      },
    ];
  }

  return [
    {
      id: 'roles',
      title: '1. เงื่อนไขสำหรับผู้ซื้อและศิลปิน',
      items: [
        'เงื่อนไขสำหรับผู้ซื้อ: กรุณาตรวจสอบประเภทสิทธิ์การใช้งาน รายละเอียดภาพ และยอดชำระรวมก่อนกดยืนยันคำสั่งซื้อทุกครั้ง (ไฟล์ส่งมอบเป็นไฟล์ดิจิทัล PNG/JPG เท่านั้น ไม่มีจัดส่งพัสดุ)',
        'เงื่อนไขสำหรับศิลปิน: ศิลปินต้องเผยแพร่เฉพาะผลงานที่สร้างสรรค์เองและมีลิขสิทธิ์ถูกต้อง 100% ห้ามนำงานผู้อื่นมาแอบอ้างหรือละเมิดลิขสิทธิ์ หากตรวจพบจะถูกระงับผลงานและบัญชีทันที',
        'ความโปร่งใสก่อนชำระเงิน: ระบบจะแสดงส่วนแบ่งศิลปิน 95% และค่าธรรมเนียมแพลตฟอร์ม 5% ให้ผู้ซื้อและศิลปินตรวจสอบชัดเจนทุกครั้งก่อนชำระเงิน',
      ],
    },
    {
      id: 'licenses',
      title: '2. สิทธิ์การใช้งานส่วนตัว เชิงพาณิชย์ ข้อห้ามขายต่อ และข้อห้ามฝึก AI',
      items: [
        'สิทธิ์การใช้งานแบบส่วนตัว (Personal License): ใช้ตั้งรูปโปรไฟล์ ภาพหน้าจอ สะสมส่วนตัว หรือใช้งานที่ไม่ก่อให้เกิดรายได้เท่านั้น',
        'สิทธิ์การใช้งานเชิงพาณิชย์ (Commercial License): สำหรับใช้ทำสตรีมมิ่ง YouTube/TikTok ปกนิยาย สื่อโฆษณา หรือสินค้าเชิงพาณิชย์ตามขอบเขตของผลงานชิ้นนั้น',
        'การห้ามขายต่อหรือแจกจ่ายไฟล์: ห้ามผู้ซื้อนำไฟล์ไปขายต่อ แจกจ่ายสาธารณะ อัปโหลดซ้ำเพื่อแจกฟรี หรือแอบอ้างความเป็นเจ้าของผลงานโดยเด็ดขาด',
        'การห้ามนำผลงานไปใช้ฝึก AI (No-AI Training): ห้ามนำผลงานศิลปะและภาพร่างทั้งหมดบน E-gallery ไปใช้เก็บข้อมูล ฝึกสอนโมเดล AI (Machine Learning / LoRA) หรือสร้างผลงานเลียนแบบโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจากศิลปิน',
      ],
    },
    {
      id: 'commission-rules',
      title: '3. ระยะเวลาส่งมอบงานและจำนวนครั้งที่แก้ไขงาน (Commission)',
      items: [
        'ระยะเวลาส่งมอบงาน: โดยเฉลี่ยประมาณ 4–14 วัน (ขึ้นอยู่กับรายละเอียดงานและคิวของศิลปิน โดยแสดงประมาณการบนการ์ดของศิลปินแต่ละราย)',
        'จำนวนครั้งที่แก้ไขงานได้: รองรับการแก้ไขในขั้นตอน "ตรวจสอบภาพร่าง (Draft Review)" ได้ฟรี 2–3 ครั้ง (เช่น ปรับท่าทาง สี หรือรายละเอียดเล็กน้อยก่อนลงสีจริง) หากขอรื้อโครงสร้างใหม่ทั้งหมดหลังอนุมัติภาพร่างอาจมีค่าใช้จ่ายเพิ่มเติมตามตกลง',
      ],
    },
    {
      id: 'refunds',
      title: '4. นโยบายคืนเงิน กรณีศิลปินไม่ส่งงาน และขั้นตอนการยื่นข้อพิพาท',
      items: [
        'นโยบายคืนเงิน (Refund Policy): คืนเงินเต็มจำนวนในกรณีโอนซ้ำ รายการถูกยกเลิกก่อนเริ่มงาน หรือผลงานไม่พร้อมส่งมอบตามข้อตกลง',
        'กรณีศิลปินไม่ส่งงาน: หากศิลปินไม่สามารถส่งภาพร่างหรือไฟล์งานฉบับสมบูรณ์ได้ภายในกำหนดเวลาโดยไม่แจ้งเหตุอันควร ผู้ซื้อมีสิทธิ์ขอคืนเงินเต็มจำนวนผ่านระบบข้อพิพาท',
        'ขั้นตอนการยื่นข้อพิพาท (Dispute): ผู้ซื้อหรือศิลปินกดปุ่ม "แจ้งข้อพิพาท" ในหน้าติดตามงาน /commissions พร้อมระบุเหตุผลและหลักฐาน จากนั้นผู้ดูแลระบบ (Admin) จะตรวจสอบข้อมูลและแจ้งผลตัดสินที่เป็นธรรมภายในระบบ',
      ],
    },
    {
      id: 'privacy',
      title: '5. นโยบายความเป็นส่วนตัวและการจัดการไฟล์อ้างอิงของลูกค้า',
      items: [
        'การจัดการไฟล์อ้างอิง (Reference Files): รูปภาพอ้างอิงที่ลูกค้าอัปโหลดในบรีฟงานจะถูกเข้าถึงได้เฉพาะศิลปินผู้รับงานและผู้ดูแลระบบเพื่อการทำงานเท่านั้น ห้ามนำไปเผยแพร่หรือจำหน่ายต่อ',
        'นโยบายความเป็นส่วนตัว: ข้อมูลอีเมล สลิปการโอนเงิน และข้อมูลบัญชีธนาคารสำหรับถอนเงินถูกเก็บรักษาอย่างปลอดภัย ใช้เพื่อการยืนยันตัวตน ตรวจสลิป และสรุปบัญชีเท่านั้น',
      ],
    },
    {
      id: 'contact',
      title: '6. ช่องทางติดต่อผู้ดูแลระบบ (Admin Support)',
      items: [
        'อีเมลติดต่อผู้ดูแลระบบ: bbom0903@gmail.com (สำหรับแจ้งปัญหาสลิปการโอนเงิน ยื่นข้อพิพาท หรือร้องเรียนการละเมิดลิขสิทธิ์)',
        'บัญชีรับชำระเงินทางการของแพลตฟอร์ม: พร้อมเพย์ 082-324-7377 · ธนาคารกสิกรไทย เลขบัญชี 201366237 (ชื่อบัญชี นาย ศุภกร ศุภลา)',
      ],
    },
  ];
});
</script>

<template>
  <main class="max-w-4xl mx-auto px-3.5 sm:px-6 py-6 sm:py-10 space-y-5">
    <div class="surface-panel p-4 sm:p-8 space-y-5 shadow-card">
      <div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-stone-100">
        <div>
          <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900">{{ locale.t('terms.title') }}</h1>
          <p class="text-xs sm:text-sm text-zinc-600 mt-1">{{ locale.t('terms.subtitle') }}</p>
        </div>
        <span class="px-3 py-1.5 rounded-lg bg-violet-50 border border-violet-200 text-violet-800 text-xs font-extrabold shrink-0">
          {{ locale.t('terms.feeBadge', { percent: feePercent }) }}
        </span>
      </div>

      <!-- Clear 5% Fee Banner -->
      <div class="p-4 rounded-xl bg-gradient-to-r from-violet-950 to-indigo-950 text-white space-y-1.5">
        <p class="text-xs sm:text-sm font-extrabold text-violet-200">
          {{ locale.t('terms.feeExampleTitle', { percent: feePercent }) }}
        </p>
        <p class="text-xs sm:text-sm text-zinc-100 leading-relaxed">
          {{ locale.t('terms.feeExampleDesc', { artist: (artistPercent * 10).toLocaleString(), fee: (feePercent * 10).toLocaleString() }) }}
        </p>
      </div>

      <!-- Quick Jump Links -->
      <nav aria-label="Terms sections" class="flex flex-wrap gap-1.5">
        <a
          v-for="sec in sections"
          :key="sec.id"
          :href="`#${sec.id}`"
          class="px-3 py-1 rounded-full text-xs font-semibold bg-stone-100 text-zinc-700 hover:bg-violet-100 hover:text-violet-800 transition"
        >
          {{ sec.title }}
        </a>
      </nav>

      <!-- Structured Policy Sections -->
      <div class="space-y-4">
        <section
          v-for="sec in sections"
          :key="sec.id"
          :id="sec.id"
          class="p-4 sm:p-5 rounded-xl bg-[#FAF9F7] border border-stone-200/80 space-y-2.5 scroll-mt-20"
        >
          <h2 class="text-base font-extrabold text-zinc-900">{{ sec.title }}</h2>
          <ul class="space-y-2 text-xs sm:text-sm text-zinc-700 leading-relaxed list-disc pl-5">
            <li v-for="(item, idx) in sec.items" :key="idx">{{ item }}</li>
          </ul>
        </section>
      </div>

      <!-- Custom Admin Terms (if configured) -->
      <section v-if="adminTerms" class="p-4 sm:p-5 rounded-xl bg-white border border-violet-200 space-y-2">
        <h2 class="text-sm font-extrabold text-violet-900">{{ locale.t('terms.adminExtraTitle') }}</h2>
        <div class="whitespace-pre-line text-xs sm:text-sm text-zinc-700 leading-relaxed">
          {{ adminTerms }}
        </div>
      </section>
    </div>
  </main>
</template>

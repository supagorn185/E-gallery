USE `egallery`;

-- Demo password for all accounts: password123
SET @pwd = '$2a$10$PkOvBW3jTtPjJgH/IqM2weO856Ewk1aZsV5kpNuiBy/l9EkP8QL.S';

INSERT INTO `users`
  (`id`, `username`, `email`, `password_hash`, `display_name`, `role`, `bio`, `commission_open`, `max_queue`, `commission_starting_price`, `turnaround_days`, `is_verified`, `total_sales`, `wallet_balance`, `is_active`, `is_banned`)
VALUES
  (1, 'admin', 'bbom0903@gmail.com', @pwd, 'E-Gallery Admin', 'admin', 'ผู้ดูแลระบบ E-Gallery', 0, 0, 0.00, 0, 1, 0, 0.00, 1, 0),
  (2, 'customer1', 'b3064135@gmail.com', @pwd, 'Nong_Ploy', 'customer', 'นักสะสมงานศิลปะดิจิทัล', 0, 0, 0.00, 0, 1, 0, 0.00, 1, 0),
  (3, 'mikoto_art', 'kam099019@gmail.com', @pwd, 'Mikoto_Art', 'artist', 'นักวาดภาพอนิเมะสไตล์ละมุน โทนสีม่วง-พาสเทล', 1, 5, 750.00, 5, 1, 12500, 4250.00, 1, 0),
  (4, 'pixeldream', 'sohi3682@gmail.com', @pwd, 'PixelDream', 'artist', 'สร้างสรรค์ฉากแฟนตาซีและโลกจินตนาการความละเอียดสูง', 1, 4, 1200.00, 10, 1, 7900, 3100.00, 1, 0),
  (5, 'ryuart', 'supagorn377@gmail.com', @pwd, 'RyuArt', 'artist', 'ออกแบบตัวละครอนิเมะโทนเข้ม-คูล และภาพประกอบเกม', 1, 6, 850.00, 7, 1, 10200, 5400.00, 1, 0),
  (6, 'nekostudio', 'bommbomm223o@gmail.com', @pwd, 'NekoStudio', 'artist', 'งานภาพสัตว์เลี้ยง Chibi และฉากอบอุ่นสบายตา', 1, 5, 600.00, 4, 0, 6300, 1850.00, 1, 0),
  (7, 'sakura_art', 'doggun2234@gmail.com', @pwd, 'Sakura_Art', 'artist', 'ภาพตัวละครอนิเมะแสงละมุนและ Character Sheet', 1, 5, 700.00, 6, 1, 8700, 2900.00, 1, 0)
ON DUPLICATE KEY UPDATE `display_name` = VALUES(`display_name`), `email` = VALUES(`email`);

INSERT INTO `categories` (`id`, `slug`, `name`, `name_en`, `sort_order`, `is_active`) VALUES
  (1, 'anime', 'อนิเมะ', 'Anime', 1, 1),
  (2, 'game', 'เกม', 'Game', 2, 1),
  (3, 'character', 'ตัวละคร', 'Character', 3, 1),
  (4, 'background', 'ภาพพื้นหลัง', 'Background', 4, 1),
  (5, 'chibi', 'งานสไตล์จิ๋ว', 'Chibi', 5, 1),
  (6, 'illustration', 'ภาพประกอบ', 'Illustration', 6, 1),
  (7, 'other', 'อื่นๆ', 'Other', 7, 1)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

INSERT INTO `artworks`
  (`id`, `artist_id`, `category_id`, `category`, `title`, `description`, `badge`, `price`, `preview_url`, `file_url`, `license_type`, `rating`, `review_count`, `sales_count`, `status`)
VALUES
  (1, 3, 1, 'anime', 'ภาพอนิเมะสาวน่ารัก สไตล์มินิมอล', 'ไฟล์ PNG ความละเอียด 4K พร้อมพื้นหลังโปร่งใส', 'popular', 750.00, '/uploads/artworks/art-1.png', 'files/art-1.png', 'personal', 4.90, 2100, 420, 'published'),
  (2, 4, 4, 'background', 'ภาพวิวแฟนตาซี เมืองลอยฟ้า', 'ฉาก Background แฟนตาซีสำหรับเกมและนิยายภาพ', 'new', 1200.00, '/uploads/artworks/art-2.png', 'files/art-2.png', 'commercial', 5.00, 892, 310, 'published'),
  (3, 5, 3, 'character', 'ภาพตัวละครชาย สไตล์อนิเมะเท่ๆ', 'ไฟล์ PNG ความละเอียดสูงพร้อมแสงเงาครบชุด', 'featured', 850.00, '/uploads/artworks/art-3.png', 'files/art-3.png', 'personal', 4.90, 1500, 515, 'published'),
  (4, 6, 5, 'chibi', 'ภาพแมวนอนในห้องอบอุ่น', 'ภาพประกอบสัตว์เลี้ยงบรรยากาศแสงแดดยามเช้า', 'none', 600.00, '/uploads/artworks/art-4.png', 'files/art-4.png', 'personal', 4.80, 743, 280, 'published'),
  (5, 7, 6, 'illustration', 'ภาพอนิเมะสาวใส่หูฟัง', 'ภาพประกอบโทนพาสเทลสดใส เหมาะทำโปรไฟล์และสตรีม', 'none', 700.00, '/uploads/artworks/art-5.png', 'files/art-5.png', 'personal', 4.90, 1200, 390, 'published'),
  (6, 5, 2, 'game', 'เซ็ตไอเทม RPG แฟนตาซี', 'ชุดไอคอนอาวุธและโพชั่นสำหรับโปรเจกต์เกม', 'popular', 950.00, '/uploads/artworks/art-6.png', 'files/art-6.png', 'commercial', 4.95, 640, 210, 'published')
ON DUPLICATE KEY UPDATE `title` = VALUES(`title`);

INSERT INTO `commission_rates` (`id`, `artist_id`, `title`, `size_label`, `base_price`, `description`, `is_active`) VALUES
  (1, 3, 'Headshot / Bust-up (อนิเมะ)', '2000 x 2000 px', 750.00, 'ลงสีเต็มรูปแบบ พื้นหลังเรียบง่าย', 1),
  (2, 3, 'Half-body (ครึ่งตัว)', '2500 x 3500 px', 1250.00, 'รวมพร็อพและแสงเงาละเอียด', 1),
  (3, 4, 'Fantasy Landscape / BG', '3840 x 2160 px (4K)', 1800.00, 'ฉากหลังแฟนตาซีความละเอียด 4K', 1),
  (4, 5, 'Full-body Character Design', '3000 x 4500 px', 1600.00, 'ออกแบบตัวละครเต็มตัวพร้อมแสงเงา', 1),
  (5, 6, 'Chibi Mascot', '1500 x 1500 px', 600.00, 'ตัวจิ๋วน่ารักพร้อมไฟล์พื้นหลังใส PNG', 1),
  (6, 7, 'Illustration + BG', '3000 x 2500 px', 1400.00, 'ภาพประกอบตัวละครพร้อมฉากหลัง', 1)
ON DUPLICATE KEY UPDATE `title` = VALUES(`title`);

INSERT INTO `banners` (`id`, `title`, `subtitle`, `link_url`, `is_active`, `sort_order`) VALUES
  (1, 'พื้นที่ของศิลปะ ที่สร้างได้มากกว่าที่เห็น', 'ซื้อผลงานศิลปะดิจิทัล และจ้างวาดภาพ (Commission) จากศิลปินมากมาย บนแพลตฟอร์มที่เชื่อถือได้', '/marketplace', 1, 1),
  (2, 'รวมงานวาดคุณภาพสูง จากนักวาดไทยและสากล', 'ดาวน์โหลดไฟล์ PNG / JPG ความละเอียดสูงได้ทันทีหลังแอดมินอนุมัติการชำระเงิน', '/marketplace', 1, 2),
  (3, 'สั่งวาดภาพตรงใจ ติดตามงานแบบเรียลไทม์', 'ตรวจสอบคิวว่าง อัปโหลดภาพอ้างอิง คำนวณราคาอัตโนมัติ ค่าธรรมเนียมโปร่งใสเพียง 5%', '/commissions', 1, 3)
ON DUPLICATE KEY UPDATE `title` = VALUES(`title`);

INSERT INTO `platform_settings` (`setting_key`, `setting_value`) VALUES
  ('platform_fee_rate', '0.05'),
  ('terms_of_service', '1. ระบบ E-gallery เป็นแพลตฟอร์มซื้อขายผลงานศิลปะดิจิทัลและรับจ้างวาดภาพ (Commission) ในรูปแบบไฟล์ดิจิทัลเท่านั้น ไม่รวมการจัดส่งชิ้นงานจริง\n2. ค่าธรรมเนียมแพลตฟอร์มคิดในอัตราที่กำหนด (ค่าเริ่มต้น 5%) โดยระบบจะคำนวณให้ตรวจสอบก่อนชำระเงิน\n3. ห้ามจำหน่ายหรืออัปโหลดผลงานที่ละเมิดลิขสิทธิ์ หรือผิดกฎหมาย หากตรวจพบผู้ดูแลระบบมีสิทธิ์ระงับผลงานหรือบัญชีทันที\n4. กรณีเกิดข้อพิพาทในงานจ้างวาดภาพ ผู้ดูแลระบบสามารถพิจารณาแทรกแซง ยกเลิก หรือคืนเงินได้ตามความเหมาะสม')
ON DUPLICATE KEY UPDATE `setting_value` = VALUES(`setting_value`);

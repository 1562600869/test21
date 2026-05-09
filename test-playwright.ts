import { chromium } from 'playwright';

async function testPlaywright() {
  console.log('🚀 开始测试 Playwright JS 页面渲染...');

  try {
    console.log('\n1️⃣ 启动浏览器...');
    const browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    console.log('✅ 浏览器启动成功');

    console.log('\n2️⃣ 创建上下文和页面...');
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      viewport: { width: 1920, height: 1080 },
    });

    const page = await context.newPage();
    console.log('✅ 上下文和页面创建成功');

    console.log('\n3️⃣ 测试1: 访问 example.com (静态页面)...');
    const startTime1 = Date.now();
    await page.goto('https://example.com', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    const title1 = await page.title();
    const content1 = await page.evaluate(() => document.body.innerText);
    console.log(`✅ 访问成功!`);
    console.log(`   - 标题: ${title1}`);
    console.log(`   - 内容长度: ${content1.length} 字符`);
    console.log(`   - 响应时间: ${Date.now() - startTime1}ms`);

    console.log('\n4️⃣ 测试2: 测试 JavaScript 执行...');
    const jsResult = await page.evaluate(() => {
      const dynamicContent = document.createElement('div');
      dynamicContent.id = 'test-dynamic';
      dynamicContent.textContent = '动态内容: ' + new Date().toISOString();
      document.body.appendChild(dynamicContent);
      return {
        title: document.title,
        dynamicId: dynamicContent.id,
        dynamicText: dynamicContent.textContent,
        timestamp: Date.now(),
      };
    });
    console.log(`✅ JS 执行成功!`);
    console.log(`   - 动态元素ID: ${jsResult.dynamicId}`);
    console.log(`   - 动态内容: ${jsResult.dynamicText}`);

    console.log('\n5️⃣ 测试3: 模拟用户交互 (截图)...');
    await page.screenshot({ path: 'screenshot-example.png', fullPage: true });
    console.log('✅ 截图保存成功: screenshot-example.png');

    console.log('\n6️⃣ 测试4: 访问有复杂 JS 的页面 (bing.com)...');
    const startTime2 = Date.now();
    await page.goto('https://www.bing.com', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    const title2 = await page.title();
    const content2 = await page.evaluate(() => document.body.innerText);
    console.log(`✅ 访问成功!`);
    console.log(`   - 标题: ${title2}`);
    console.log(`   - 内容长度: ${content2.length} 字符`);
    console.log(`   - 响应时间: ${Date.now() - startTime2}ms`);

    console.log('\n7️⃣ 测试5: 检查 DOM 元素...');
    const elements = await page.evaluate(() => {
      const allElements = document.querySelectorAll('*');
      const interactiveElements = document.querySelectorAll('button, input, a, form');
      const scripts = document.querySelectorAll('script');
      return {
        totalElements: allElements.length,
        interactiveElements: interactiveElements.length,
        scriptCount: scripts.length,
      };
    });
    console.log(`✅ DOM 分析完成!`);
    console.log(`   - 总元素数: ${elements.totalElements}`);
    console.log(`   - 交互元素: ${elements.interactiveElements}`);
    console.log(`   - Script 标签: ${elements.scriptCount}`);

    console.log('\n8️⃣ 清理资源...');
    await page.close();
    await context.close();
    await browser.close();
    console.log('✅ 资源清理完成');

    console.log('\n🎉🎉🎉 Playwright JS 页面渲染测试全部通过! 🎉🎉🎉');
    console.log('\n✅ 功能验证结果:');
    console.log('   ✅ 浏览器启动和关闭');
    console.log('   ✅ 页面导航');
    console.log('   ✅ JavaScript 执行');
    console.log('   ✅ DOM 操作');
    console.log('   ✅ 截图功能');
    console.log('   ✅ 网络请求处理');

  } catch (error) {
    console.error('\n❌ 测试失败:');
    console.error(error);
    process.exit(1);
  }
}

testPlaywright();

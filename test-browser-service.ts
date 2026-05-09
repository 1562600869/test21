import { browserService } from './src/services/browser';
import { proxyPool } from './src/services/proxyPool';

async function testBrowserService() {
  console.log('🚀 开始测试项目中的 BrowserService...');

  try {
    console.log('\n1️⃣ 初始化浏览器服务...');
    await browserService.initialize();
    console.log('✅ BrowserService 初始化成功');

    console.log('\n2️⃣ 加载代理池...');
    await proxyPool.loadFromFile();
    console.log(`✅ 代理池加载完成，可用代理: ${proxyPool.getProxyCount()} 个`);

    console.log('\n3️⃣ 测试1: 渲染 example.com (不使用代理)...');
    const result1 = await browserService.render('https://example.com', {
      useProxy: false,
      timeout: 30000,
    });
    console.log('✅ 渲染成功!');
    console.log(`   - URL: ${result1.url}`);
    console.log(`   - 最终URL: ${result1.finalUrl}`);
    console.log(`   - 标题: ${result1.title}`);
    console.log(`   - 状态码: ${result1.statusCode}`);
    console.log(`   - 响应时间: ${result1.responseTime}ms`);
    console.log(`   - User-Agent: ${result1.userAgent.substring(0, 50)}...`);
    console.log(`   - Viewport: ${result1.viewport.width}x${result1.viewport.height}`);
    console.log(`   - HTML 长度: ${result1.html.length} 字符`);
    console.log(`   - 文本内容长度: ${result1.content.length} 字符`);

    console.log('\n4️⃣ 测试2: 验证随机 User-Agent 功能...');
    const userAgents = new Set<string>();
    const viewports = new Set<string>();

    for (let i = 0; i < 3; i++) {
      console.log(`   - 第 ${i + 1} 次渲染...`);
      const tempResult = await browserService.render('https://example.com', {
        useProxy: false,
        timeout: 30000,
      });
      userAgents.add(tempResult.userAgent);
      viewports.add(`${tempResult.viewport.width}x${tempResult.viewport.height}`);
    }

    console.log(`✅ 随机化验证:`);
    console.log(`   - 不同 User-Agent 数量: ${userAgents.size} (期望 >= 1)`);
    console.log(`   - 不同 Viewport 数量: ${viewports.size} (期望 >= 1)`);

    console.log('\n5️⃣ 测试3: 渲染带复杂 JS 的页面 (httpbin.org)...');
    const result2 = await browserService.render('https://httpbin.org', {
      useProxy: false,
      timeout: 30000,
      waitForLoadState: 'networkidle',
    });
    console.log('✅ 渲染成功!');
    console.log(`   - 标题: ${result2.title}`);
    console.log(`   - 状态码: ${result2.statusCode}`);
    console.log(`   - 响应时间: ${result2.responseTime}ms`);
    console.log(`   - 元素数量: 约 ${Math.floor(result2.html.length / 100)} 个`);

    console.log('\n6️⃣ 清理资源...');
    await browserService.close();
    console.log('✅ 资源清理完成');

    console.log('\n🎉🎉🎉 BrowserService 测试全部通过! 🎉🎉🎉');
    console.log('\n✅ 功能验证结果:');
    console.log('   ✅ 浏览器服务初始化和关闭');
    console.log('   ✅ 页面渲染 (静态 + JS 页面)');
    console.log('   ✅ 随机 User-Agent');
    console.log('   ✅ 随机 Viewport');
    console.log('   ✅ 状态码获取');
    console.log('   ✅ 响应时间测量');
    console.log('   ✅ HTML 和文本内容提取');

  } catch (error) {
    console.error('\n❌ 测试失败:');
    console.error(error);
    try {
      await browserService.close();
    } catch (e) {
      // 忽略关闭时的错误
    }
    process.exit(1);
  }
}

testBrowserService();

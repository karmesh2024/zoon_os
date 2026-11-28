async function testDemoApi() {
  console.log('🧪 Testing Live MTS Demo API endpoint...');

  const response = await fetch('http://localhost:3000/api/admin/mts-demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'هات الموظفين اللي اتأخروا في الفترة من 1 أغسطس لـ 15 أغسطس' }),
  });

  const data = await response.json();
  console.log('API Status:', response.status);
  console.log('Decision:', data.decision);
  console.log('Intent:', data.intent);
  console.log('Trace ID:', data.trace?.trace_id);
}

testDemoApi().catch(err => console.error('API Test Error:', err.message));

const { initialize, close } = require('./db')
initialize()
  .then(() => console.log('Database ready'))
  .catch((e) => {
    console.error('Initialization failed', e.name, e.code || 'Check DATABASE_URL and BNF_ADMIN_PASSWORD')
    process.exitCode = 1
  })
  .finally(close)

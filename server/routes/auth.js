const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../models/database');
const { verifyToken } = require('../middleware/auth');
const { validateRegister, validateLogin } = require('../middleware/validator');
const { sanitizeObject } = require('../utils/sanitize');

// 生成JWT令牌
const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

// 用户注册
router.post('/register', validateRegister, async (req, res) => {
  try {
    const { username, email, password } = sanitizeObject(req.body);

    // 检查用户名是否已存在
    const existingUser = await db.get(
      'SELECT * FROM users WHERE username = ? OR email = ?',
      [username, email]
    );

    if (existingUser) {
      return res.status(400).json({ error: '用户名或邮箱已被注册' });
    }

    // 加密密码
    const hashedPassword = await bcrypt.hash(password, 10);

    // 创建用户
    const result = await db.run(
      'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
      [username, email, hashedPassword]
    );

    const user = {
      id: result.id,
      username,
      email,
      role: 'user'
    };

    const token = generateToken(user);

    res.status(201).json({
      message: '注册成功',
      user: { id: user.id, username: user.username, email: user.email, role: user.role },
      token
    });
  } catch (error) {
    console.error('注册失败:', error);
    res.status(500).json({ error: '注册失败，请稍后重试' });
  }
});

// 微信小程序登录
router.post('/wechat-login', async (req, res) => {
  try {
    const { code, userInfo } = req.body;

    if (!code) {
      return res.status(400).json({ error: '缺少登录凭证' });
    }

    // 调用微信接口获取openid
    // 注意：实际生产环境需要配置 WECHAT_APPID 和 WECHAT_SECRET
    const appid = process.env.WECHAT_APPID;
    const secret = process.env.WECHAT_SECRET;

    let openid;

    if (appid && secret) {
      // 生产环境：调用微信接口
      const https = require('https');
      const wxUrl = `https://api.weixin.qq.com/sns/jscode2session?appid=${appid}&secret=${secret}&js_code=${code}&grant_type=authorization_code`;

      const wxRes = await new Promise((resolve, reject) => {
        https.get(wxUrl, (response) => {
          let data = '';
          response.on('data', chunk => data += chunk);
          response.on('end', () => {
            try {
              resolve(JSON.parse(data));
            } catch (parseErr) {
              reject(new Error('微信接口返回格式异常'));
            }
          });
        }).on('error', reject);
      });

      if (wxRes.errcode) {
        return res.status(400).json({ error: '微信登录失败: ' + wxRes.errmsg });
      }

      openid = wxRes.openid;
    } else {
      // 开发环境：使用code作为模拟openid
      openid = 'wx_' + code.substring(0, 20);
    }

    // 查找或创建用户
    let user = await db.get('SELECT * FROM users WHERE wechat_openid = ?', [openid]);

    if (!user) {
      // 创建新用户（微信 OpenID 前缀按 AppID 相同，取尾部随机段并处理重名约束避免 UNIQUE 500）
      const safeOpenid = String(openid || '').replace(/[^a-zA-Z0-9_-]/g, '') || String(Date.now());
      const openidTail = (safeOpenid.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || safeOpenid.slice(-6) || 'wx');
      const rawNick = String(userInfo?.nickName || '').trim().slice(0, 32);
      const baseNickname = rawNick || (`微信用户_${openidTail}`);
      const avatar = String(userInfo?.avatarUrl || '').trim().slice(0, 500);
      // 为微信用户生成全局唯一的默认 email 和占位 password
      const defaultEmail = `wx_${safeOpenid.slice(0, 64)}@wechat.placeholder`;
      const defaultPassword = await bcrypt.hash(openid + Date.now(), 10);

      let inserted = null;
      let finalUsername = baseNickname;
      for (let attempt = 0; attempt < 6; attempt++) {
        if (attempt === 0) {
          finalUsername = baseNickname.slice(0, 50);
        } else if (attempt === 1) {
          finalUsername = `${baseNickname.slice(0, 42)}_${openidTail}`.slice(0, 50);
        } else {
          const randSuffix = Math.random().toString(36).slice(2, 6);
          finalUsername = `${baseNickname.slice(0, 36)}_${openidTail}_${randSuffix}`.slice(0, 50);
        }
        try {
          inserted = await db.run(
            'INSERT INTO users (username, email, password, wechat_openid, avatar, role) VALUES (?, ?, ?, ?, ?, ?)',
            [finalUsername, defaultEmail, defaultPassword, openid, avatar, 'user']
          );
          break;
        } catch (insertErr) {
          const msg = String(insertErr && insertErr.message || '');
          const isConstraint = insertErr && (insertErr.code === 'SQLITE_CONSTRAINT' || /UNIQUE constraint failed/i.test(msg));
          if (!isConstraint) throw insertErr;
          // 并发重复登录时优先回查已创建的同 openid 用户
          const raceUser = await db.get('SELECT * FROM users WHERE wechat_openid = ?', [openid]);
          if (raceUser) {
            user = raceUser;
            break;
          }
          if (/users\.username/i.test(msg) && attempt < 5) {
            continue;
          }
          throw insertErr;
        }
      }

      if (!user && inserted) {
        user = {
          id: inserted.id,
          username: finalUsername,
          wechat_openid: openid,
          avatar,
          role: 'user'
        };
      }
    }

    const token = generateToken(user);

    res.json({
      message: '登录成功',
      user: {
        id: user.id,
        username: user.username,
        avatar: user.avatar,
        role: user.role
      },
      token
    });
  } catch (error) {
    console.error('微信登录失败:', error);
    res.status(500).json({ error: '登录失败，请稍后重试' });
  }
});

// 用户登录
router.post('/login', validateLogin, async (req, res) => {
  try {
    const { username, password } = req.body;

    // 查找用户
    const user = await db.get(
      'SELECT * FROM users WHERE username = ? OR email = ?',
      [username, username]
    );

    if (!user) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    // 验证密码
    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const token = generateToken(user);

    res.json({
      message: '登录成功',
      user: { id: user.id, username: user.username, email: user.email, role: user.role },
      token
    });
  } catch (error) {
    console.error('登录失败:', error);
    res.status(500).json({ error: '登录失败，请稍后重试' });
  }
});

// Validate an existing JWT and recover the current user on page reload.
// The admin console uses this endpoint to restore a saved session.
router.get('/me', verifyToken, (req, res) => {
  const user = req.user;
  res.json({ user: {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role
  } });
});

module.exports = router;

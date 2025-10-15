const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const { Pool } = require('pg');
const path = require('path');

const app = express();
const PORT = 3000;


const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'BlogDB',
    password: 'mybuddy100', 
    port: 5432,
});


app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use(session({
    secret: 'blog-secret-key-12345',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 3600000 }
}));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));


const requireAuth = (req, res, next) => {
    if (!req.session.userId) {
        return res.redirect('/signin');
    }
    next();
};

// Routes
app.get('/', (req, res) => {
    if (req.session.userId) {
        res.redirect('/blogs');
    } else {
        res.redirect('/signin');
    }
});

app.get('/signup', (req, res) => {
    res.render('signup', { error: null });
});

app.post('/signup', async (req, res) => {
    const { user_id, password, name, email } = req.body;
    try {
        const checkUser = await pool.query('SELECT * FROM users WHERE user_id = $1', [user_id]);
        if (checkUser.rows.length > 0) {
            return res.render('signup', { error: 'User ID already taken. Please choose a different one.' });
        }
        await pool.query('INSERT INTO users (user_id, password, name, email) VALUES ($1, $2, $3, $4)', [user_id, password, name, email]);
        res.redirect('/signin');
    } catch (err) {
        console.error(err);
        res.render('signup', { error: 'An error occurred. Please try again.' });
    }
});

app.get('/signin', (req, res) => {
    res.render('signin', { error: null });
});

app.post('/signin', async (req, res) => {
    const { user_id, password } = req.body;
    try {
        const result = await pool.query('SELECT * FROM users WHERE user_id = $1 AND password = $2', [user_id, password]);
        if (result.rows.length === 0) {
            return res.render('signin', { error: 'Invalid user ID or password.' });
        }
        req.session.userId = result.rows[0].user_id;
        req.session.userName = result.rows[0].name;
        res.redirect('/blogs');
    } catch (err) {
        console.error(err);
        res.render('signin', { error: 'An error occurred. Please try again.' });
    }
});

app.get('/signout', (req, res) => {
    req.session.destroy();
    res.redirect('/signin');
});

app.get('/blogs', requireAuth, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM blogs ORDER BY date_created DESC');
        res.render('blogs', { blogs: result.rows, currentUser: req.session.userId, userName: req.session.userName });
    } catch (err) {
        console.error(err);
        res.status(500).send('Error retrieving blogs');
    }
});

app.get('/blogs/new', requireAuth, (req, res) => {
    res.render('new-blog', { userName: req.session.userName });
});

app.post('/blogs', requireAuth, async (req, res) => {
    const { title, body } = req.body;
    try {
        await pool.query('INSERT INTO blogs (creator_name, creator_user_id, title, body) VALUES ($1, $2, $3, $4)', [req.session.userName, req.session.userId, title, body]);
        res.redirect('/blogs');
    } catch (err) {
        console.error(err);
        res.status(500).send('Error creating blog post');
    }
});

app.get('/blogs/:id/edit', requireAuth, async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query('SELECT * FROM blogs WHERE blog_id = $1', [id]);
        if (result.rows.length === 0) {
            return res.status(404).send('Blog not found');
        }
        const blog = result.rows[0];
        if (blog.creator_user_id !== req.session.userId) {
            return res.status(403).send('You can only edit your own posts');
        }
        res.render('edit-blog', { blog, userName: req.session.userName });
    } catch (err) {
        console.error(err);
        res.status(500).send('Error retrieving blog');
    }
});

app.post('/blogs/:id', requireAuth, async (req, res) => {
    const { id } = req.params;
    const { title, body } = req.body;
    try {
        const checkBlog = await pool.query('SELECT creator_user_id FROM blogs WHERE blog_id = $1', [id]);
        if (checkBlog.rows.length === 0 || checkBlog.rows[0].creator_user_id !== req.session.userId) {
            return res.status(403).send('You can only edit your own posts');
        }
        await pool.query('UPDATE blogs SET title = $1, body = $2, date_modified = CURRENT_TIMESTAMP WHERE blog_id = $3', [title, body, id]);
        res.redirect('/blogs');
    } catch (err) {
        console.error(err);
        res.status(500).send('Error updating blog');
    }
});

app.post('/blogs/:id/delete', requireAuth, async (req, res) => {
    const { id } = req.params;
    try {
        const checkBlog = await pool.query('SELECT creator_user_id FROM blogs WHERE blog_id = $1', [id]);
        if (checkBlog.rows.length === 0 || checkBlog.rows[0].creator_user_id !== req.session.userId) {
            return res.status(403).send('You can only delete your own posts');
        }
        await pool.query('DELETE FROM blogs WHERE blog_id = $1', [id]);
        res.redirect('/blogs');
    } catch (err) {
        console.error(err);
        res.status(500).send('Error deleting blog');
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
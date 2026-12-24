<?php
/**
 * Plugin Name: Mission Church Cloud Run Auto-Publisher & Sync Bridge
 * Description: Headless HMAC-SHA256 authenticated WordPress REST endpoints (/wp-json/mission/v1/inventory, /wp-json/mission/v1/publish, /wp-json/mission/v1/snippets, /wp-json/mission/v1/cache/flush, and /wp-json/mission/v1/backup) deployed via Code Snippets for Cloud Run -> WordPress publishing, updating, trashing/untrashing, MEC repeat/exception management, Elementor Custom Code updates, media sideloading, and full cache flushing.
 * Version: 1.2.0
 */

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Resolve shared HMAC secret from server environment or WordPress options table.
 * Store via wp-config / env or `update_option('mission_sync_hmac_secret', '...')`.
 * Never hardcode production secrets in version-controlled source files.
 */
function mission_sync_secret() {
    $envSecret = getenv('MISSION_APPROVAL_SECRET');
    if (is_string($envSecret) && $envSecret !== '') {
        return trim($envSecret);
    }
    return trim((string) get_option('mission_sync_hmac_secret', ''));
}

function mission_verify_sig($req) {
    $s = mission_sync_secret();
    if ($s === '') {
        return false;
    }
    $sig = $req->get_header('x_mission_signature');
    if ($sig && hash_equals(hash_hmac('sha256', $req->get_body(), $s), strtolower(trim($sig)))) {
        return true;
    }
    $d = $req->get_header('x_approval_secret');
    return ($d && hash_equals($s, trim($d)));
}

add_action('rest_api_init', function () {
    register_rest_route('mission/v1', '/inventory', array(
        'methods' => 'GET',
        'permission_callback' => function ($r) {
            return current_user_can('edit_posts') || mission_verify_sig($r);
        },
        'callback' => 'mission_cloud_inventory_cb',
    ));
    register_rest_route('mission/v1', '/publish', array(
        'methods' => 'POST',
        'permission_callback' => function ($r) {
            return current_user_can('edit_posts') || mission_verify_sig($r);
        },
        'callback' => 'mission_cloud_publish_cb',
    ));
    register_rest_route('mission/v1', '/snippets', array(
        'methods' => 'GET',
        'permission_callback' => function ($r) {
            return current_user_can('manage_options') || mission_verify_sig($r);
        },
        'callback' => 'mission_cloud_snippets_get_cb',
    ));
    register_rest_route('mission/v1', '/snippets', array(
        'methods' => 'POST',
        'permission_callback' => function ($r) {
            return current_user_can('manage_options') || mission_verify_sig($r);
        },
        'callback' => 'mission_cloud_snippets_update_cb',
    ));
    register_rest_route('mission/v1', '/cache/flush', array(
        'methods' => 'POST',
        'permission_callback' => function ($r) {
            return current_user_can('edit_posts') || mission_verify_sig($r);
        },
        'callback' => 'mission_cloud_cache_flush_cb',
    ));
    register_rest_route('mission/v1', '/backup', array(
        'methods' => 'GET',
        'permission_callback' => function ($r) {
            return current_user_can('manage_options') || mission_verify_sig($r);
        },
        'callback' => 'mission_cloud_backup_cb',
    ));
});

function mission_sideload_img($d) {
    if (!function_exists('media_handle_sideload')) {
        require_once ABSPATH . 'wp-admin/includes/image.php';
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/media.php';
    }
    $t = sanitize_text_field($d['title'] ?? 'Mission Event');
    if (!empty($d['imageBase64'])) {
        $m = sanitize_text_field($d['imageMimeType'] ?? 'image/jpeg');
        $ext = strpos($m, 'png') !== false ? 'png' : (strpos($m, 'webp') !== false ? 'webp' : 'jpg');
        $up = wp_upload_bits(sanitize_file_name($d['filename'] ?? ('mission-' . time() . '.' . $ext)), null, base64_decode($d['imageBase64']));
        if (empty($up['error']) && !empty($up['file'])) {
            $ft = wp_check_filetype($up['file'], null);
            $aid = wp_insert_attachment(array(
                'post_mime_type' => $ft['type'] ?: $m,
                'post_title' => $t,
                'post_content' => '',
                'post_status' => 'inherit',
            ), $up['file']);
            if (!is_wp_error($aid) && $aid) {
                wp_update_attachment_metadata($aid, wp_generate_attachment_metadata($aid, $up['file']));
                update_post_meta($aid, '_wp_attachment_image_alt', $t);
                return (int) $aid;
            }
        }
    } elseif (!empty($d['imageUrl']) && filter_var($d['imageUrl'], FILTER_VALIDATE_URL)) {
        $tmp = download_url(esc_url_raw($d['imageUrl']), 20);
        if (!is_wp_error($tmp)) {
            $ext = pathinfo((string) parse_url($d['imageUrl'], PHP_URL_PATH), PATHINFO_EXTENSION) ?: 'jpg';
            $id = media_handle_sideload(array(
                'name' => sanitize_file_name('mission-' . time() . '.' . $ext),
                'tmp_name' => $tmp,
            ), 0, $t);
            if (!is_wp_error($id)) {
                return (int) $id;
            }
            @unlink($tmp);
        }
    }
    return 0;
}

function mission_t2mec($ts, $dh) {
    $h24 = preg_match('/^(\d{1,2}):(\d{2})/', (string) $ts, $m) ? (int) $m[1] : (int) $dh;
    $min = isset($m[2]) ? sprintf('%02d', (int) $m[2]) : '00';
    return array(
        'hour' => (string) ($h24 % 12 ?: 12),
        'minutes' => $min,
        'ampm' => $h24 >= 12 ? 'PM' : 'AM',
        'seconds' => $h24 * 3600 + ((int) $min) * 60,
    );
}

function mission_existing_mec_time($eid, $prefix, $default_hour) {
    $hour = (int) get_post_meta($eid, "mec_{$prefix}_time_hour", true);
    $min = get_post_meta($eid, "mec_{$prefix}_time_minutes", true);
    $ampm = strtoupper((string) get_post_meta($eid, "mec_{$prefix}_time_ampm", true));
    if ($hour > 0 && ($ampm === 'AM' || $ampm === 'PM')) {
        $h24 = ($hour % 12) + ($ampm === 'PM' ? 12 : 0);
        $min_str = sprintf('%02d', (int) $min);
        return sprintf('%02d:%s', $h24, $min_str);
    }
    return sprintf('%02d:00', (int) $default_hour);
}

function mission_sync_mec_schedule($eid, $sd, $ed, $start_time, $end_time) {
    $s = mission_t2mec($start_time, 12);
    $e = mission_t2mec($end_time, 14);
    $md = array(
        'start' => array('date' => $sd, 'hour' => $s['hour'], 'minutes' => $s['minutes'], 'ampm' => $s['ampm']),
        'end' => array('date' => $ed, 'hour' => $e['hour'], 'minutes' => $e['minutes'], 'ampm' => $e['ampm']),
        'allday' => 0,
        'hide_end_time' => 0,
    );
    update_post_meta($eid, 'mec_start_date', $sd);
    update_post_meta($eid, 'mec_end_date', $ed);
    update_post_meta($eid, 'mec_date', $md);
    update_post_meta($eid, 'mec_start_time_hour', $s['hour']);
    update_post_meta($eid, 'mec_start_time_minutes', $s['minutes']);
    update_post_meta($eid, 'mec_start_time_ampm', $s['ampm']);
    update_post_meta($eid, 'mec_start_day_seconds', $s['seconds']);
    update_post_meta($eid, 'mec_end_time_hour', $e['hour']);
    update_post_meta($eid, 'mec_end_time_minutes', $e['minutes']);
    update_post_meta($eid, 'mec_end_time_ampm', $e['ampm']);
    update_post_meta($eid, 'mec_end_day_seconds', $e['seconds']);
    if (get_post_meta($eid, 'mec_repeat_status', true) === '') {
        update_post_meta($eid, 'mec_repeat_status', 0);
    }
    update_post_meta($eid, 'mec_public', 1);

    global $wpdb;
    $t1 = $wpdb->prefix . 'mec_events';
    $t2 = $wpdb->prefix . 'mec_dates';
    $repeat_val = (string) get_post_meta($eid, 'mec_repeat_type', true);
    if ($wpdb->get_var("SHOW TABLES LIKE '{$t1}'") === $t1) {
        $wpdb->replace($t1, array(
            'post_id' => $eid,
            'start' => $sd,
            'repeat' => $repeat_val,
            'time_start' => $s['seconds'],
            'time_end' => $e['seconds'],
            'end' => $ed,
        ));
    }
    if ($wpdb->get_var("SHOW TABLES LIKE '{$t2}'") === $t2) {
        $tstart = strtotime($sd . ' 00:00:00') + $s['seconds'];
        $tend = strtotime($ed . ' 00:00:00') + $e['seconds'];
        $wpdb->delete($t2, array('post_id' => $eid));
        $wpdb->insert($t2, array(
            'post_id' => $eid,
            'dstart' => $sd,
            'dend' => $ed,
            'tstart' => $tstart,
            'tend' => $tend,
            'public' => 1,
        ));
    }
}

function mission_flush_all_caches() {
    $w3tc_flushed = false;
    $elementor_cleared = false;
    $object_cache_flushed = false;

    if (function_exists('w3tc_flush_all')) {
        w3tc_flush_all();
        $w3tc_flushed = true;
    }
    if (
        class_exists('\Elementor\Plugin') &&
        isset(\Elementor\Plugin::$instance->files_manager) &&
        method_exists(\Elementor\Plugin::$instance->files_manager, 'clear_cache')
    ) {
        \Elementor\Plugin::$instance->files_manager->clear_cache();
        $elementor_cleared = true;
    }
    if (function_exists('wp_cache_flush')) {
        wp_cache_flush();
        $object_cache_flushed = true;
    }

    return array(
        'w3tcFlushed' => $w3tc_flushed,
        'elementorCacheCleared' => $elementor_cleared,
        'objectCacheFlushed' => $object_cache_flushed,
    );
}

function mission_normalize_date_list($raw) {
    $items = is_array($raw) ? $raw : explode(',', (string) $raw);
    $clean = array();
    foreach ($items as $item) {
        $d = trim((string) $item);
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && !in_array($d, $clean, true)) {
            $clean[] = $d;
        }
    }
    sort($clean);
    return $clean;
}

function mission_normalize_advanced_days($raw) {
    $items = is_array($raw) ? $raw : explode(',', (string) $raw);
    $clean = array();
    foreach ($items as $item) {
        $v = trim((string) $item);
        if (preg_match('/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\.[1-5l]$/i', $v)) {
            $parts = explode('.', $v);
            $norm = ucfirst(strtolower($parts[0])) . '.' . strtolower($parts[1]);
            if (!in_array($norm, $clean, true)) {
                $clean[] = $norm;
            }
        }
    }
    return $clean;
}

function mission_cloud_cache_flush_cb() {
    return new WP_REST_Response(array(
        'ok' => true,
        'action' => 'flush_cache',
        'caches' => mission_flush_all_caches(),
    ), 200);
}

/**
 * Auto-hide expired date-specific posts from the public Homepage post grid
 * while keeping them published (HTTP 200) in the blog archive & permalinks.
 * Evergreen posts with no `mission_expires_at` meta always remain eligible.
 */
function mission_filter_expired_homepage_posts($query) {
    if (is_admin() || !is_front_page()) {
        return;
    }
    $pt = $query->get('post_type');
    $is_post_query = ($pt === 'post' || (is_array($pt) && $pt === array('post')));
    if (!$is_post_query) {
        return;
    }

    $today = function_exists('wp_date') ? wp_date('Y-m-d') : current_time('Y-m-d');
    $expiry_clause = array(
        'relation' => 'OR',
        array(
            'key' => 'mission_expires_at',
            'compare' => 'NOT EXISTS',
        ),
        array(
            'key' => 'mission_expires_at',
            'value' => '',
            'compare' => '=',
        ),
        array(
            'key' => 'mission_expires_at',
            'value' => $today,
            'compare' => '>',
            'type' => 'DATE',
        ),
    );

    $existing = $query->get('meta_query');
    if (is_array($existing) && !empty($existing)) {
        $query->set('meta_query', array('relation' => 'AND', $existing, $expiry_clause));
    } else {
        $query->set('meta_query', $expiry_clause);
    }
}
add_action('pre_get_posts', 'mission_filter_expired_homepage_posts', 20);

function mission_schedule_expiry_cron() {
    if (!wp_next_scheduled('mission_daily_expiry_cache_check')) {
        wp_schedule_event(time() + 300, 'hourly', 'mission_daily_expiry_cache_check');
    }
}
add_action('init', 'mission_schedule_expiry_cron');

function mission_check_expired_posts_cache_flush() {
    $today = function_exists('wp_date') ? wp_date('Y-m-d') : current_time('Y-m-d');
    if (get_option('mission_last_expiry_flush_date') === $today) {
        return;
    }
    $matches = get_posts(array(
        'post_type' => 'post',
        'post_status' => 'publish',
        'posts_per_page' => 1,
        'fields' => 'ids',
        'meta_query' => array(
            array(
                'key' => 'mission_expires_at',
                'value' => $today,
                'compare' => '=',
                'type' => 'DATE',
            ),
        ),
    ));
    if (!empty($matches)) {
        mission_flush_all_caches();
        update_option('mission_last_expiry_flush_date', $today, false);
    }
}
add_action('mission_daily_expiry_cache_check', 'mission_check_expired_posts_cache_flush');

function mission_cloud_snippets_get_cb($req) {
    $filter_id = (int) ($req->get_param('id') ?: 0);
    $args = array(
        'post_type' => 'elementor_snippet',
        'post_status' => array('publish', 'draft', 'private', 'pending'),
        'posts_per_page' => 50,
        'orderby' => 'ID',
        'order' => 'ASC',
    );
    if ($filter_id > 0) {
        $args['post__in'] = array($filter_id);
    }
    $items = get_posts($args);
    $out = array();
    foreach ($items as $p) {
        $meta_code = (string) get_post_meta($p->ID, '_elementor_code', true);
        $content_code = (string) $p->post_content;
        $storage = ($meta_code !== '' || $content_code === '') ? '_elementor_code' : 'post_content';
        $code = $storage === '_elementor_code' ? $meta_code : $content_code;
        $out[] = array(
            'id' => (int) $p->ID,
            'title' => (string) $p->post_title,
            'status' => (string) $p->post_status,
            'modified' => (string) $p->post_modified,
            'location' => (string) get_post_meta($p->ID, '_elementor_location', true),
            'priority' => (string) get_post_meta($p->ID, '_elementor_priority', true),
            'storage' => $storage,
            'code' => $code,
            'length' => strlen($code),
            'sha256' => hash('sha256', $code),
        );
    }
    return new WP_REST_Response(array(
        'ok' => true,
        'count' => count($out),
        'snippets' => $out,
    ), 200);
}

function mission_cloud_snippets_update_cb($req) {
    $d = $req->get_json_params() ?: array();
    $snippet_id = isset($d['snippetId']) ? (int) $d['snippetId'] : 0;
    if ($snippet_id <= 0 || get_post_type($snippet_id) !== 'elementor_snippet') {
        return new WP_REST_Response(array('error' => 'Invalid snippetId'), 404);
    }
    if (!array_key_exists('code', $d) || !is_string($d['code'])) {
        return new WP_REST_Response(array('error' => 'String field "code" is required'), 400);
    }

    $code = $d['code'];
    $existing_meta = (string) get_post_meta($snippet_id, '_elementor_code', true);
    $existing_post = get_post($snippet_id);
    $use_meta = ($existing_meta !== '' || ($existing_post && (string) $existing_post->post_content === ''));

    // Preserve raw <style> and <script> tags inside Elementor Custom Code snippets
    $has_kses = function_exists('kses_remove_filters') && function_exists('kses_init_filters');
    if ($has_kses) {
        kses_remove_filters();
    }
    try {
        $uargs = array('ID' => $snippet_id);
        if (!$use_meta) {
            $uargs['post_content'] = wp_slash($code);
        }
        if (array_key_exists('title', $d) && trim((string) $d['title']) !== '') {
            $uargs['post_title'] = sanitize_text_field($d['title']);
        }
        $updated = count($uargs) > 1 ? wp_update_post($uargs, true) : $snippet_id;
        if ($use_meta && !is_wp_error($updated)) {
            update_post_meta($snippet_id, '_elementor_code', wp_slash($code));
        }
    } finally {
        if ($has_kses) {
            kses_init_filters();
        }
    }

    if (is_wp_error($updated)) {
        return new WP_REST_Response(array('error' => $updated->get_error_message()), 500);
    }

    $p = get_post($snippet_id);
    $saved_code = $use_meta
        ? (string) get_post_meta($snippet_id, '_elementor_code', true)
        : ($p ? (string) $p->post_content : '');
    $flush = !array_key_exists('flushCache', $d) || (bool) $d['flushCache'];
    $caches = $flush ? mission_flush_all_caches() : null;

    return new WP_REST_Response(array(
        'ok' => true,
        'snippet' => array(
            'id' => (int) $snippet_id,
            'title' => $p ? (string) $p->post_title : '',
            'status' => $p ? (string) $p->post_status : '',
            'storage' => $use_meta ? '_elementor_code' : 'post_content',
            'length' => strlen($saved_code),
            'sha256' => hash('sha256', $saved_code),
            'modified' => $p ? (string) $p->post_modified : '',
        ),
        'caches' => $caches,
    ), 200);
}

function mission_cloud_inventory_cb($req) {
    $per_page = max(1, min(100, (int) ($req->get_param('per_page') ?: 30)));
    $allowed = array('publish', 'draft', 'future', 'pending', 'private');
    $raw_statuses = array_filter(array_map('trim', explode(',', (string) ($req->get_param('statuses') ?: 'publish,draft,future'))));
    $statuses = array_values(array_intersect($raw_statuses, $allowed));
    if (empty($statuses)) {
        $statuses = array('publish', 'draft', 'future');
    }

    $collect = function ($ptype) use ($per_page, $statuses) {
        $items = get_posts(array(
            'post_type' => $ptype,
            'post_status' => $statuses,
            'posts_per_page' => $per_page,
            'orderby' => 'modified',
            'order' => 'DESC',
        ));
        $out = array();
        foreach ($items as $p) {
            $thumb_id = (int) get_post_thumbnail_id($p->ID);
            $row = array(
                'id' => (int) $p->ID,
                'postType' => $p->post_type,
                'status' => $p->post_status,
                'title' => $p->post_title,
                'slug' => $p->post_name,
                'date' => $p->post_date,
                'modified' => $p->post_modified,
                'link' => get_permalink($p->ID),
                'editUrl' => admin_url("post.php?post={$p->ID}&action=edit"),
                'featuredMediaId' => $thumb_id ?: null,
                'featuredMediaUrl' => $thumb_id ? wp_get_attachment_url($thumb_id) : null,
            );
            if ($ptype === 'post') {
                $exp = (string) get_post_meta($p->ID, 'mission_expires_at', true);
                $row['expiresAt'] = $exp !== '' ? $exp : null;
            }
            if ($ptype === 'mec-events') {
                $row['mec'] = array(
                    'startDate' => (string) get_post_meta($p->ID, 'mec_start_date', true),
                    'endDate' => (string) get_post_meta($p->ID, 'mec_end_date', true),
                    'startHour' => (string) get_post_meta($p->ID, 'mec_start_time_hour', true),
                    'startMinutes' => (string) get_post_meta($p->ID, 'mec_start_time_minutes', true),
                    'startAmpm' => (string) get_post_meta($p->ID, 'mec_start_time_ampm', true),
                    'endHour' => (string) get_post_meta($p->ID, 'mec_end_time_hour', true),
                    'endMinutes' => (string) get_post_meta($p->ID, 'mec_end_time_minutes', true),
                    'endAmpm' => (string) get_post_meta($p->ID, 'mec_end_time_ampm', true),
                    'repeatStatus' => (string) get_post_meta($p->ID, 'mec_repeat_status', true),
                    'repeatType' => (string) get_post_meta($p->ID, 'mec_repeat_type', true),
                    'advancedDays' => get_post_meta($p->ID, 'mec_advanced_days', true) ?: array(),
                    'notInDays' => (string) get_post_meta($p->ID, 'mec_not_in_days', true),
                    'inDays' => (string) get_post_meta($p->ID, 'mec_in_days', true),
                );
            }
            $out[] = $row;
        }
        return $out;
    };

    return new WP_REST_Response(array(
        'ok' => true,
        'posts' => $collect('post'),
        'events' => $collect('mec-events'),
    ), 200);
}

function mission_cloud_publish_cb($req) {
    $d = $req->get_json_params() ?: array();
    $action = strtolower(trim((string) ($d['action'] ?? '')));
    $post_id = isset($d['postId']) ? (int) $d['postId'] : 0;
    $event_id = isset($d['eventId']) ? (int) $d['eventId'] : 0;

    if ($action === 'flush_cache') {
        $caches = mission_flush_all_caches();
        return new WP_REST_Response(array(
            'ok' => true,
            'action' => 'flush_cache',
            'cacheFlushed' => !empty($caches['w3tcFlushed']),
            'caches' => $caches,
        ), 200);
    }

    if ($action === 'trash' || ($d['status'] ?? '') === 'trash' || $action === 'untrash') {
        $is_untrash = ($action === 'untrash');
        if ($post_id <= 0 && $event_id <= 0) {
            return new WP_REST_Response(array('error' => 'postId or eventId required for trash/untrash'), 400);
        }
        $out = array('ok' => true, 'action' => $is_untrash ? 'untrash' : 'trash');
        if ($post_id > 0) {
            if (get_post_type($post_id) !== 'post') {
                return new WP_REST_Response(array('error' => 'Invalid postId'), 404);
            }
            $r = $is_untrash ? wp_untrash_post($post_id) : wp_trash_post($post_id);
            $out['post'] = array(
                'id' => $post_id,
                'ok' => (bool) $r,
                'status' => get_post_status($post_id),
            );
        }
        if ($event_id > 0) {
            if (get_post_type($event_id) !== 'mec-events') {
                return new WP_REST_Response(array('error' => 'Invalid eventId'), 404);
            }
            $r = $is_untrash ? wp_untrash_post($event_id) : wp_trash_post($event_id);
            $out['event'] = array(
                'id' => $event_id,
                'ok' => (bool) $r,
                'status' => get_post_status($event_id),
            );
        }
        $caches = mission_flush_all_caches();
        $out['cacheFlushed'] = !empty($caches['w3tcFlushed']);
        $out['caches'] = $caches;
        return new WP_REST_Response($out, 200);
    }

    $create_post = isset($d['createPost']) ? (bool) $d['createPost'] : ($post_id > 0 || $event_id <= 0);
    $create_event = isset($d['createMecEvent']) ? (bool) $d['createMecEvent'] : ($event_id > 0 || $post_id <= 0);
    $has_title = array_key_exists('title', $d) && trim((string) $d['title']) !== '';
    $title = $has_title ? sanitize_text_field($d['title']) : '';

    $needs_title = ($create_post && $post_id <= 0) || ($create_event && $event_id <= 0);
    if ($needs_title && !$has_title) {
        return new WP_REST_Response(array('error' => 'Title required when creating a new post or event'), 400);
    }

    $allowed_statuses = array('draft', 'publish', 'future', 'pending', 'private');
    $st = in_array($d['status'] ?? 'draft', $allowed_statuses, true) ? $d['status'] : 'draft';
    $explicit_mid = isset($d['featuredMediaId']) ? (int) $d['featuredMediaId'] : 0;
    $mid = $explicit_mid > 0 ? $explicit_mid : mission_sideload_img($d);

    $res = array(
        'ok' => true,
        'featuredMediaId' => $mid ?: null,
        'featuredMediaUrl' => $mid ? wp_get_attachment_url($mid) : null,
    );

    $apply_optional_fields = function (&$args) use ($d, $has_title, $title, $allowed_statuses) {
        if ($has_title) {
            $args['post_title'] = $title;
        }
        if (array_key_exists('content', $d)) {
            $args['post_content'] = wp_kses_post($d['content']);
        }
        if (array_key_exists('excerpt', $d)) {
            $args['post_excerpt'] = sanitize_textarea_field($d['excerpt']);
        }
        if (array_key_exists('status', $d) && in_array($d['status'], $allowed_statuses, true)) {
            $args['post_status'] = $d['status'];
        }
        if (!empty($d['postDate']) && preg_match('/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/', (string) $d['postDate'])) {
            $local_dt = str_replace('T', ' ', (string) $d['postDate']);
            if (strlen($local_dt) === 16) {
                $local_dt .= ':00';
            }
            $args['post_date'] = $local_dt;
            $args['post_date_gmt'] = get_gmt_from_date($local_dt);
            $args['edit_date'] = true;
        }
    };

    if ($create_post) {
        if ($post_id > 0) {
            if (get_post_type($post_id) !== 'post') {
                return new WP_REST_Response(array('error' => 'Invalid postId'), 404);
            }
            $uargs = array('ID' => $post_id);
            $apply_optional_fields($uargs);
            $pid = count($uargs) > 1 ? wp_update_post($uargs, true) : $post_id;
            if (is_wp_error($pid)) {
                return new WP_REST_Response(array('error' => $pid->get_error_message()), 500);
            }
            if ($mid > 0) {
                set_post_thumbnail($post_id, $mid);
            }
            if (array_key_exists('expiresAt', $d)) {
                $exp_raw = trim((string) ($d['expiresAt'] ?? ''));
                if ($exp_raw === '') {
                    delete_post_meta($post_id, 'mission_expires_at');
                } elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', $exp_raw)) {
                    update_post_meta($post_id, 'mission_expires_at', $exp_raw);
                }
            }
            $saved_exp = (string) get_post_meta($post_id, 'mission_expires_at', true);
            $res['post'] = array(
                'id' => $post_id,
                'updated' => true,
                'status' => get_post_status($post_id),
                'expiresAt' => $saved_exp !== '' ? $saved_exp : null,
                'link' => get_permalink($post_id),
                'editUrl' => admin_url("post.php?post={$post_id}&action=edit"),
            );
        } else {
            $cargs = array(
                'post_type' => 'post',
                'post_title' => $title,
                'post_content' => wp_kses_post($d['content'] ?? ''),
                'post_excerpt' => sanitize_textarea_field($d['excerpt'] ?? ''),
                'post_status' => $st,
                'post_author' => 2,
            );
            $apply_optional_fields($cargs);
            $pid = wp_insert_post($cargs, true);
            if (!is_wp_error($pid)) {
                if ($mid > 0) {
                    set_post_thumbnail($pid, $mid);
                }
                if (array_key_exists('expiresAt', $d)) {
                    $exp_raw = trim((string) ($d['expiresAt'] ?? ''));
                    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $exp_raw)) {
                        update_post_meta($pid, 'mission_expires_at', $exp_raw);
                    }
                }
                $saved_exp = (string) get_post_meta($pid, 'mission_expires_at', true);
                $res['post'] = array(
                    'id' => $pid,
                    'updated' => false,
                    'status' => get_post_status($pid),
                    'expiresAt' => $saved_exp !== '' ? $saved_exp : null,
                    'link' => get_permalink($pid),
                    'editUrl' => admin_url("post.php?post={$pid}&action=edit"),
                );
            }
        }
    }

    if ($create_event) {
        if ($event_id > 0) {
            if (get_post_type($event_id) !== 'mec-events') {
                return new WP_REST_Response(array('error' => 'Invalid eventId'), 404);
            }
            $uargs = array('ID' => $event_id);
            $apply_optional_fields($uargs);
            $eid = count($uargs) > 1 ? wp_update_post($uargs, true) : $event_id;
            if (is_wp_error($eid)) {
                return new WP_REST_Response(array('error' => $eid->get_error_message()), 500);
            }
            if ($mid > 0) {
                set_post_thumbnail($event_id, $mid);
            }
            $has_schedule_update = array_key_exists('startDate', $d)
                || array_key_exists('endDate', $d)
                || array_key_exists('startTime', $d)
                || array_key_exists('endTime', $d);
            $sd = preg_match('/^\d{4}-\d{2}-\d{2}$/', $d['startDate'] ?? '')
                ? $d['startDate']
                : ((string) get_post_meta($event_id, 'mec_start_date', true) ?: gmdate('Y-m-d'));
            if ($has_schedule_update) {
                $ed = preg_match('/^\d{4}-\d{2}-\d{2}$/', $d['endDate'] ?? '')
                    ? $d['endDate']
                    : ((string) get_post_meta($event_id, 'mec_end_date', true) ?: $sd);
                $st_time = $d['startTime'] ?? mission_existing_mec_time($event_id, 'start', 12);
                $en_time = $d['endTime'] ?? mission_existing_mec_time($event_id, 'end', 14);
                mission_sync_mec_schedule($event_id, $sd, $ed, $st_time, $en_time);
            }

            $repeat_updated = false;
            global $wpdb;
            $t1 = $wpdb->prefix . 'mec_events';
            $has_t1 = ($wpdb->get_var("SHOW TABLES LIKE '{$t1}'") === $t1);

            if (array_key_exists('notInDays', $d)) {
                $dates = mission_normalize_date_list($d['notInDays']);
                $dates_str = implode(',', $dates);
                update_post_meta($event_id, 'mec_not_in_days', $dates_str);
                if ($has_t1) {
                    $cols = $wpdb->get_col("SHOW COLUMNS FROM {$t1}", 0);
                    if (is_array($cols) && in_array('not_in_days', $cols, true)) {
                        $wpdb->update($t1, array('not_in_days' => $dates_str), array('post_id' => $event_id));
                    }
                }
                $repeat_updated = true;
            }
            if (array_key_exists('advancedDays', $d)) {
                $adv_days = mission_normalize_advanced_days($d['advancedDays']);
                update_post_meta($event_id, 'mec_advanced_days', $adv_days);
                update_post_meta($event_id, 'mec_repeat_status', 1);
                update_post_meta($event_id, 'mec_repeat_type', 'advanced');
                if ($has_t1) {
                    $cols = $wpdb->get_col("SHOW COLUMNS FROM {$t1}", 0);
                    $upd = array();
                    if (is_array($cols) && in_array('repeat', $cols, true)) {
                        $upd['repeat'] = 'advanced';
                    }
                    if (is_array($cols) && in_array('days', $cols, true)) {
                        $upd['days'] = implode(',', $adv_days);
                    }
                    if (!empty($upd)) {
                        $wpdb->update($t1, $upd, array('post_id' => $event_id));
                    }
                }
                $repeat_updated = true;
            }
            if ($repeat_updated && class_exists('MEC') && has_action('mec_save_event_data')) {
                do_action('mec_save_event_data', $event_id, array());
            }

            $res['event'] = array(
                'id' => $event_id,
                'updated' => true,
                'status' => get_post_status($event_id),
                'startDate' => (string) get_post_meta($event_id, 'mec_start_date', true) ?: $sd,
                'mec' => array(
                    'repeatStatus' => (string) get_post_meta($event_id, 'mec_repeat_status', true),
                    'repeatType' => (string) get_post_meta($event_id, 'mec_repeat_type', true),
                    'advancedDays' => get_post_meta($event_id, 'mec_advanced_days', true) ?: array(),
                    'notInDays' => (string) get_post_meta($event_id, 'mec_not_in_days', true),
                ),
                'link' => get_permalink($event_id),
                'editUrl' => admin_url("post.php?post={$event_id}&action=edit"),
            );
        } else {
            $cargs = array(
                'post_type' => 'mec-events',
                'post_title' => $title,
                'post_content' => wp_kses_post($d['content'] ?? ''),
                'post_excerpt' => sanitize_textarea_field($d['excerpt'] ?? ''),
                'post_status' => $st,
                'post_author' => 2,
            );
            $apply_optional_fields($cargs);
            $eid = wp_insert_post($cargs, true);
            if (!is_wp_error($eid)) {
                if ($mid > 0) {
                    set_post_thumbnail($eid, $mid);
                }
                $sd = preg_match('/^\d{4}-\d{2}-\d{2}$/', $d['startDate'] ?? '') ? $d['startDate'] : gmdate('Y-m-d');
                $ed = preg_match('/^\d{4}-\d{2}-\d{2}$/', $d['endDate'] ?? '') ? $d['endDate'] : $sd;
                mission_sync_mec_schedule($eid, $sd, $ed, $d['startTime'] ?? '12:00', $d['endTime'] ?? '14:00');
                $res['event'] = array(
                    'id' => $eid,
                    'updated' => false,
                    'status' => get_post_status($eid),
                    'startDate' => $sd,
                    'link' => get_permalink($eid),
                    'editUrl' => admin_url("post.php?post={$eid}&action=edit"),
                );
            }
        }
    }

    $caches = mission_flush_all_caches();
    $res['cacheFlushed'] = !empty($caches['w3tcFlushed']);
    $res['caches'] = $caches;
    return new WP_REST_Response($res, 200);
}

function mission_cloud_backup_cb() {
    if (!function_exists('get_plugins')) {
        require_once ABSPATH . 'wp-admin/includes/plugin.php';
    }
    return new WP_REST_Response(array(
        'exportedAt' => gmdate('c'),
        'timezone' => get_option('timezone_string'),
        'activePlugins' => get_option('active_plugins', array()),
        'pages' => count(get_posts(array('post_type' => 'page', 'numberposts' => -1))),
        'posts' => count(get_posts(array('post_type' => 'post', 'numberposts' => -1))),
        'events' => count(get_posts(array('post_type' => 'mec-events', 'numberposts' => -1))),
    ), 200);
}

<?php
/**
 * Plugin Name: AmarSocialChat Connector
 * Description: Lets AmarSocialChat set the SEO title, meta description and focus keyword (Yoast SEO / Rank Math) on articles it publishes.
 * Version: 1.0.0
 * Author: AmarSocialChat
 * Requires at least: 5.6
 * License: GPLv2 or later
 */

if (!defined('ABSPATH')) {
    exit;
}

add_action('init', function () {
    $keys = array(
        '_yoast_wpseo_title',
        '_yoast_wpseo_metadesc',
        '_yoast_wpseo_focuskw',
        'rank_math_title',
        'rank_math_description',
        'rank_math_focus_keyword',
    );
    foreach ($keys as $key) {
        register_post_meta('post', $key, array(
            'type'              => 'string',
            'single'            => true,
            'show_in_rest'      => true,
            'sanitize_callback' => 'sanitize_text_field',
            // Only people who can edit the post may change its SEO fields.
            'auth_callback'     => function ($allowed, $meta_key, $post_id) {
                return current_user_can('edit_post', $post_id);
            },
        ));
    }
});

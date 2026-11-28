// @ts-nocheck
import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { apiLogger, logger } from "../logger-safe";

/**
 * Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ù…Ø¹Ø±Ù Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù… Ø§Ù„Ø­Ø§Ù„ÙŠ (user_id) Ù…Ù† Ø§Ù„Ø·Ù„Ø¨
 */
export async function getCurrentUserId(
  request: NextRequest,
): Promise<string | null> {
  try {
    logger.debug("[getCurrentUserId] Starting to get user ID...");
    // Ù…Ø­Ø§ÙˆÙ„Ø© Ø§Ù„Ø­ØµÙˆÙ„ Ù…Ù† headers Ø£ÙˆÙ„Ø§Ù‹ (Ø§Ù„Ø£ÙˆÙ„ÙˆÙŠØ© Ù„Ù„ØªÙˆÙƒÙ† ÙÙŠ Authorization header)
    const authHeader = request.headers.get("authorization") ||
      request.headers.get("Authorization");
    logger.debug("[getCurrentUserId] Auth header exists:", {
      exists: !!authHeader,
      length: authHeader?.length || 0,
    });

    if (authHeader) {
      const token = authHeader.replace("Bearer ", "").trim();
      logger.debug("[getCurrentUserId] Token extracted", {
        length: token?.length || 0,
        isValid: !!(token && token !== "null" && token !== "undefined"),
      });

      if (token && token !== "null" && token !== "undefined") {
        try {
          const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
              auth: {
                persistSession: false,
                autoRefreshToken: false,
              },
              global: {
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              },
            },
          );

          logger.debug(
            "[getCurrentUserId] Calling supabase.auth.getUser with token...",
          );
          const { data: { user }, error } = await supabase.auth.getUser(token);

          if (!error && user) {
            logger.debug("[getCurrentUserId] User found from token:", {
              userId: user.id,
            });
            return user.id;
          } else if (error) {
            apiLogger.warn(
              "[getCurrentUserId] Error getting user from token:",
              { error: error.message },
            );
          } else {
            logger.warn("[getCurrentUserId] No user returned from token");
          }
        } catch (tokenError) {
          apiLogger.warn("[getCurrentUserId] Error processing token:", {
            error: tokenError,
          });
        }
      } else {
        logger.warn("[getCurrentUserId] Token is invalid or empty");
      }
    } else {
      logger.warn("[getCurrentUserId] No auth header found");
    }

    // Ù…Ø­Ø§ÙˆÙ„Ø© Ø§Ù„Ø­ØµÙˆÙ„ Ù…Ù† cookies (Ù„Ù„Ø·Ù„Ø¨Ø§Øª Ù…Ù† Ø§Ù„Ù…ØªØµÙØ­)
    // Supabase ÙŠØ³ØªØ®Ø¯Ù… Ø¹Ø¯Ø© Ø£Ù†ÙˆØ§Ø¹ Ù…Ù† cookies
    const cookieHeader = request.headers.get("cookie") || "";
    const cookies = cookieHeader.split(";").reduce((acc, cookie) => {
      const [key, value] = cookie.trim().split("=");
      if (key && value) {
        acc[key] = value;
      }
      return acc;
    }, {} as Record<string, string>);

    // Ø§Ù„Ø¨Ø­Ø« Ø¹Ù† access token ÙÙŠ cookies
    const possibleTokenKeys = [
      "sb-access-token",
      "sb-auth-token",
      "supabase.auth.token",
      "sb-" +
      process.env.NEXT_PUBLIC_SUPABASE_URL?.split("//")[1]?.split(".")[0] +
      "-auth-token",
    ];

    for (const key of possibleTokenKeys) {
      const token = cookies[key];
      if (token) {
        try {
          const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
              auth: {
                persistSession: false,
                autoRefreshToken: false,
              },
            },
          );

          // Ù…Ø­Ø§ÙˆÙ„Ø© parse Ø§Ù„Ù€ token Ø¥Ø°Ø§ ÙƒØ§Ù† JSON
          let parsedToken = token;
          try {
            const parsed = JSON.parse(token);
            if (parsed.access_token) {
              parsedToken = parsed.access_token;
            }
          } catch {
            // Ø¥Ø°Ø§ Ù„Ù… ÙŠÙƒÙ† JSONØŒ Ø§Ø³ØªØ®Ø¯Ù…Ù‡ ÙƒÙ…Ø§ Ù‡Ùˆ
          }

          const { data: { user }, error } = await supabase.auth.getUser(
            parsedToken,
          );
          if (!error && user) {
            return user.id;
          }
        } catch (cookieError) {
          // ØªØ¬Ø§Ù‡Ù„ Ø§Ù„Ø£Ø®Ø·Ø§Ø¡ ÙˆØ§Ù„Ø§Ù†ØªÙ‚Ø§Ù„ Ù„Ù„Ù€ cookie Ø§Ù„ØªØ§Ù„ÙŠ
        }
      }
    }

    // Ù…Ø­Ø§ÙˆÙ„Ø© Ø§Ø³ØªØ®Ø¯Ø§Ù… cookies Ù…Ø¨Ø§Ø´Ø±Ø© Ù…Ø¹ Supabase client
    try {
      // Ø¥Ù†Ø´Ø§Ø¡ Supabase client Ù…Ø¹ cookies Ù…Ù† Ø§Ù„Ø·Ù„Ø¨
      const cookieString = request.headers.get("cookie") || "";
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
          global: {
            headers: {
              Cookie: cookieString,
            },
          },
        },
      );

      const { data: { user }, error } = await supabase.auth.getUser();
      if (!error && user) {
        return user.id;
      }
    } catch (cookieError) {
      apiLogger.warn("[getCurrentUserId] Error using cookies:", {
        error: cookieError,
      });
    }

    return null;
  } catch (error) {
    apiLogger.error("[getCurrentUserId] Error getting current user:", {
      error,
    });
    return null;
  }
}

/**
 * Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ù…Ø¹Ø±Ù Ø§Ù„Ù…Ø³Ø¤ÙˆÙ„ (admin.id) Ù…Ù† user_id
 */
export async function getCurrentAdminId(
  request: NextRequest,
): Promise<string | null> {
  try {
    logger.debug("[getCurrentAdminId] Starting to get admin ID...");

    // Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ø§Ù„ØªÙˆÙƒÙ† Ø£ÙˆÙ„Ø§Ù‹
    const authHeader = request.headers.get("authorization") ||
      request.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "").trim();

    logger.debug("[getCurrentAdminId] Token check:", {
      exists: !!token,
      length: token?.length || 0,
    });

    if (!token || token === "null" || token === "undefined") {
      logger.warn("[getCurrentAdminId] No valid token found");
      return null;
    }

    // Ø§Ø³ØªØ®Ø¯Ø§Ù… Ø§Ù„ØªÙˆÙƒÙ† Ù„Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ user_id Ù…Ø¨Ø§Ø´Ø±Ø©
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    );

    // Ø§Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ user Ù…Ù† Ø§Ù„ØªÙˆÙƒÙ†
    logger.debug("[getCurrentAdminId] Calling supabase.auth.getUser...");
    const { data: { user }, error: userError } = await supabase.auth.getUser(
      token,
    );

    if (userError) {
      apiLogger.error("[getCurrentAdminId] Error getting user from token:", {
        error: userError.message,
      });
      return null;
    }

    if (!user) {
      logger.warn("[getCurrentAdminId] No user returned from token");
      return null;
    }

    logger.debug("[getCurrentAdminId] User ID from token:", {
      userId: user.id,
    });

    // Ø§Ù„Ø¨Ø­Ø« Ø¹Ù† admin.id Ù…Ù† user_id
    // Ø§Ø³ØªØ®Ø¯Ø§Ù… Service Role Key Ù…Ø¨Ø§Ø´Ø±Ø© Ù„ØªØ¬Ù†Ø¨ Ù…Ø´Ø§ÙƒÙ„ RLS
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (serviceRoleKey) {
      logger.debug(
        "[getCurrentAdminId] Using service role key to query admins table",
      );
      const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        serviceRoleKey,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        },
      );

      const { data: adminData, error: adminError } = await supabaseAdmin
        .from("admins")
        .select("id")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (adminError) {
        apiLogger.error(
          "[getCurrentAdminId] Error fetching admin with service role:",
          { error: adminError },
        );
        return null;
      }

      logger.debug("[getCurrentAdminId] Admin data found:", { adminData });
      const adminId = adminData?.id || null;
      logger.debug("[getCurrentAdminId] Returning admin ID:", { adminId });
      return adminId;
    } else {
      // Fallback: Ø§Ø³ØªØ®Ø¯Ø§Ù… Supabase client Ù…Ø¹ Ø§Ù„ØªÙˆÙƒÙ†
      logger.debug(
        "[getCurrentAdminId] Service role key not found, using token-based query",
      );
      const { data: adminData, error } = await supabase
        .from("admins")
        .select("id")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (error) {
        apiLogger.error("[getCurrentAdminId] Error fetching admin:", { error });
        return null;
      }

      logger.debug("[getCurrentAdminId] Admin data found:", { adminData });
      const adminId = adminData?.id || null;
      logger.debug("[getCurrentAdminId] Returning admin ID:", { adminId });
      return adminId;
    }
  } catch (error) {
    apiLogger.error("[getCurrentAdminId] Error getting admin ID:", { error });
    return null;
  }
}


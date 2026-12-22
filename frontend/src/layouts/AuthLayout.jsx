import {
    CalendarDays,
    Gift,
    ListChecks,
    Megaphone,
} from "lucide-react";

import BrandMark from "../components/BrandMark.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";

export default function AuthLayout({ children }) {
    return (
        <div className="auth">
            <aside className="auth-aside">
                <div className="auth-brand">
                    <span className="brand-mark">
                        <BrandMark />
                    </span>

                    Family Command Center
                </div>

                <div className="auth-pitch">
                    <h2>The household, organized in one place.</h2>

                    <p>
                        Missions, rewards, the family calendar, and dinner
                        plans, shared by everyone at home.
                    </p>

                    <ul className="auth-features">
                        <li>
                            <ListChecks aria-hidden="true" />
                            Missions kids check off and parents approve
                        </li>

                        <li>
                            <Gift aria-hidden="true" />
                            XP to spend on rewards you agree on together
                        </li>

                        <li>
                            <CalendarDays aria-hidden="true" />
                            One calendar, meal plan, and shopping list
                        </li>

                        <li>
                            <Megaphone aria-hidden="true" />
                            A notice board the whole house can see
                        </li>
                    </ul>
                </div>

                <p className="auth-aside-foot">
                    Kids don&apos;t need an email: a parent creates their
                    account, or they join with the household&apos;s invite
                    code.
                </p>
            </aside>

            <main className="auth-main">
                <div className="auth-corner">
                    <ThemeToggle />
                </div>

                <div className="auth-form-wrap">
                    {children}
                </div>
            </main>
        </div>
    );
}